"""DeepSeek AI Engine (V3 / R1) for Braise v2 — Pure httpx, zero heavy SDK dependency.

Provides:
- 8 Module-Specialized RAG-grounded AI Tutors (with optional Scenario/Exercise context)
- Session Verification Gate (quiz generator + strict grader + auto-SRS gap creation)
- Feynman Technique Evaluator (4-axis rubric)
- Exam Grader (/20 with rubric)
- Exact DeepSeek token & USD budget accounting ($2.00 guard) + live /user/balance check
"""
from __future__ import annotations

import json
import re
from datetime import datetime
from typing import Any

import httpx

from .config import (
    DEEPSEEK_BASE_URL,
    DEEPSEEK_BUDGET_USD,
    DEEPSEEK_DEFAULT_MODEL,
    DEEPSEEK_PRICING,
    load_deepseek_api_key,
)
from .config import PROGRAMME
from .curriculum import MODULES
from .database import db, search_chunks

TUTOR_PERSONAS = {c: f"Professeur de première année en {m['name']} : {m['short']}." for c, m in MODULES.items()}
_DEFAUT = next(iter(MODULES))
_NIVEAU = PROGRAMME["niveau"]


def _call_chat_completions(
    *,
    model: str,
    messages: list[dict[str, str]],
    max_tokens: int = 1100,
    temperature: float | None = 0.3,
    json_mode: bool = False,
) -> tuple[str, dict]:
    """Direct HTTP call to DeepSeek OpenAI-compatible API via httpx."""
    key = load_deepseek_api_key()
    if not key:
        raise RuntimeError("Clé API DeepSeek non configurée. Ajoute-la dans Réglages.")
    if get_usage_summary()["remaining_usd"] <= 0:
        raise RuntimeError("Le budget DeepSeek est atteint. Augmente-le dans Réglages si tu veux continuer.")

    payload: dict[str, Any] = {
        "model": model,
        "messages": messages,
        "max_tokens": max_tokens,
    }
    if model != "deepseek-reasoner":
        if temperature is not None:
            payload["temperature"] = temperature
        if json_mode:
            payload["response_format"] = {"type": "json_object"}

    try:
        resp = httpx.post(
            f"{DEEPSEEK_BASE_URL}/chat/completions",
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=90.0,
        )
    except httpx.TimeoutException as e:
        raise RuntimeError("DeepSeek a mis trop de temps à répondre. Réessaie.") from e
    except Exception as e:
        raise RuntimeError(f"Erreur réseau DeepSeek : {e}") from e

    if resp.status_code == 401:
        raise RuntimeError("Clé DeepSeek refusée (401). Vérifie ta clé dans Réglages.")
    if resp.status_code == 402:
        raise RuntimeError("Solde DeepSeek insuffisant (402).")
    if resp.status_code >= 400:
        raise RuntimeError(f"Erreur DeepSeek ({resp.status_code}) : {resp.text[:220]}")

    data = resp.json()
    choices = data.get("choices") or []
    content = (choices[0].get("message") or {}).get("content", "") if choices else ""
    usage = data.get("usage") or {}
    return content, usage


def _record_usage(model: str, endpoint: str, usage: dict | Any) -> dict:
    if not usage:
        return {"prompt_tokens": 0, "completion_tokens": 0, "cost_usd": 0.0}
    if isinstance(usage, dict):
        prompt_toks = int(usage.get("prompt_tokens") or 0)
        comp_toks = int(usage.get("completion_tokens") or 0)
        cache_hit = int(usage.get("prompt_cache_hit_tokens") or 0)
    else:
        prompt_toks = int(getattr(usage, "prompt_tokens", 0) or 0)
        comp_toks = int(getattr(usage, "completion_tokens", 0) or 0)
        cache_hit = int(getattr(usage, "prompt_cache_hit_tokens", 0) or 0)
    cache_miss = max(0, prompt_toks - cache_hit)

    rates = DEEPSEEK_PRICING.get(model, DEEPSEEK_PRICING["deepseek-chat"])
    cost = (
        (cache_miss / 1_000_000.0) * rates["input_miss"]
        + (cache_hit / 1_000_000.0) * rates["input_hit"]
        + (comp_toks / 1_000_000.0) * rates["output"]
    )
    with db() as conn:
        conn.execute(
            """
            INSERT INTO api_usage (model, endpoint, prompt_tokens, cache_hit_tokens, completion_tokens, cost_usd, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (model, endpoint, prompt_toks, cache_hit, comp_toks, cost, datetime.now().isoformat(timespec="seconds")),
        )
    return {
        "prompt_tokens": prompt_toks,
        "cache_hit_tokens": cache_hit,
        "completion_tokens": comp_toks,
        "cost_usd": round(cost, 6),
    }


def get_usage_summary() -> dict:
    with db() as conn:
        row = conn.execute(
            """
            SELECT COUNT(*) AS calls,
                   COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
                   COALESCE(SUM(cache_hit_tokens), 0) AS cache_hit_tokens,
                   COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
                   COALESCE(SUM(cost_usd), 0.0) AS spent_usd
            FROM api_usage
            """
        ).fetchone()
        budget_row = conn.execute("SELECT value FROM settings WHERE key='budget_usd'").fetchone()
    budget = float(budget_row["value"]) if budget_row else DEEPSEEK_BUDGET_USD
    spent = float(row["spent_usd"] or 0.0)
    return {
        "configured": bool(load_deepseek_api_key()),
        "calls": int(row["calls"] or 0),
        "prompt_tokens": int(row["prompt_tokens"] or 0),
        "cache_hit_tokens": int(row["cache_hit_tokens"] or 0),
        "completion_tokens": int(row["completion_tokens"] or 0),
        "spent_usd": round(spent, 5),
        "budget_usd": round(budget, 2),
        "remaining_usd": round(max(0.0, budget - spent), 5),
    }


def check_live_balance(api_key: str | None = None) -> dict:
    key = (api_key or load_deepseek_api_key()).strip()
    if not key:
        return {"ok": False, "error": "Aucune clé API fournie."}
    try:
        r = httpx.get(
            f"{DEEPSEEK_BASE_URL}/user/balance",
            headers={"Authorization": f"Bearer {key}", "Accept": "application/json"},
            timeout=12.0,
        )
        if r.status_code == 200:
            data = r.json()
            return {"ok": True, "balance_info": data}
        return {"ok": False, "error": f"HTTP {r.status_code}: {r.text[:200]}"}
    except Exception as e:
        return {"ok": False, "error": str(e)}


def _extract_json(text: str) -> dict:
    text = text.strip()
    m = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.S)
    if m:
        text = m.group(1)
    else:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            text = text[start : end + 1]
    return json.loads(text)


def _format_rag_context(chunks: list[dict]) -> str:
    if not chunks:
        return "(Aucun extrait local trouvé — appuie-toi sur le programme de première année.)"
    lines = []
    for i, c in enumerate(chunks, 1):
        lines.append(f"[SOURCE {i} : {c['doc_title']} — p.{c['page_num']}]\n{c['excerpt']}")
    return "\n\n".join(lines)


def tutor_chat(
    module_code: str,
    user_message: str,
    history: list[dict],
    model: str = DEEPSEEK_DEFAULT_MODEL,
    active_doc_hint: str | None = None,
) -> dict:
    """RAG-grounded per-module DeepSeek AI Tutor."""
    mod = MODULES.get(module_code, MODULES[_DEFAUT])
    persona = TUTOR_PERSONAS.get(module_code, TUTOR_PERSONAS[_DEFAUT])
    search_q = f"{active_doc_hint or ''} {user_message}".strip()
    chunks = search_chunks(module_code, search_q, limit=5)

    with db() as conn:
        weak_concepts = [
            f"{r['title']} ({int(r['mastery'])}%)"
            for r in conn.execute(
                "SELECT title, mastery FROM concepts WHERE module_code = ? ORDER BY mastery ASC LIMIT 4",
                (module_code,),
            ).fetchall()
        ]

    context_block = f"\nCONTEXTE ACTUEL DE L'EXERCICE / SCÉNARIO :\n{active_doc_hint[:1400]}\n" if active_doc_hint else ""

    system_prompt = (
        f"Tu es le tuteur du module **{module_code} — {mod['name']}** ({_NIVEAU}, Examen le {mod['exam_date']}, Coef {mod['coef']}).\n"
        f"{persona}\n\n"
        f"RÈGLES PÉDAGOGIQUES (Science cognitive) :\n"
        f"1. Sois précis, rigoureux, structuré en français clair avec formules/étapes exactes attendues à l'examen.\n"
        f"2. Appuie-toi en priorité sur les EXTRAITS DE COURS LOCAUX ci-dessous et cite la source quand utile.\n"
        f"3. Ne fais pas de blabla. Termine par une micro-question de rappel actif (1 ligne) pour vérifier l'assimilation.\n"
        f"4. Concepts les plus faibles actuels : {', '.join(weak_concepts) or 'aucun'}.\n"
        f"{context_block}\n"
        f"--- EXTRAITS DE COURS INDEXÉS ({module_code}) ---\n"
        f"{_format_rag_context(chunks)}"
    )

    messages = [{"role": "system", "content": system_prompt}]
    for h in history[-8:]:
        messages.append({"role": h["role"], "content": h["content"]})
    messages.append({"role": "user", "content": user_message})

    reply, raw_usage = _call_chat_completions(
        model=model,
        messages=messages,
        max_tokens=1150,
        temperature=0.35,
    )
    usage = _record_usage(model, f"tutor:{module_code}", raw_usage)
    sources = [{"doc_id": c["doc_id"], "title": c["doc_title"], "page": c["page_num"]} for c in chunks[:4]]
    return {"reply": reply, "sources": sources, "usage": usage}


def generate_session_verification(
    module_code: str,
    slot_title: str,
    objectives: list[str],
    model: str = DEEPSEEK_DEFAULT_MODEL,
) -> dict:
    """Generates 3 sharp active-recall verification questions grounded in the slot's courses."""
    mod = MODULES.get(module_code, MODULES[_DEFAUT])
    query = f"{slot_title} {' '.join(objectives)}"
    chunks = search_chunks(module_code, query, limit=4)
    with db() as conn:
        notions = {
            r["id"]: r["title"]
            for r in conn.execute("SELECT id, title FROM concepts WHERE module_code = ?", (module_code,)).fetchall()
        }

    system_prompt = (
        f"Tu es l'examinateur pour le module {module_code} ({mod['name']}, {_NIVEAU}).\n"
        f"Ton rôle : empêcher l'illusion de compétence. L'étudiant vient de finir un bloc de révision sur : '{slot_title}'.\n"
        f"Objectifs visés : {json.dumps(objectives, ensure_ascii=False)}.\n"
        f"Génère EXACTEMENT 3 questions courtes et précises pour prouver l'assimilation réelle :\n"
        f"- Q1 : Rappel actif d'une définition / mécanisme clé (précision examen).\n"
        f"- Q2 : Application pratique, calcul ou comparaison piège (ce qui tombe à l'examen).\n"
        f"- Q3 : Mini-Feynman ou synthèse (« Explique en 2-3 phrases simples comment/pourquoi... »).\n"
        f"Réponds UNIQUEMENT en JSON strict de la forme :\n"
        f'{{"questions": [{{"id": 1, "type": "recall", "concept_id": "...", "prompt": "...", "key_points": ["..."]}}, ...]}}\n'
        f"concept_id est obligatoirement une clé de cette liste, la plus proche de la question : {json.dumps(notions, ensure_ascii=False)}\n\n"
        f"EXTRAITS COURS :\n{_format_rag_context(chunks)}"
    )

    content, raw_usage = _call_chat_completions(
        model=model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": "Génère les 3 questions de validation de session maintenant."},
        ],
        max_tokens=750,
        temperature=0.3,
        json_mode=True,
    )
    usage = _record_usage(model, f"verify_gen:{module_code}", raw_usage)
    data = _extract_json(content or "{}")
    return {"questions": data.get("questions", [])[:3], "usage": usage}


def grade_session_verification(
    module_code: str,
    slot_title: str,
    questions: list[dict],
    answers: list[str],
    focus_score: float,
    model: str = DEEPSEEK_DEFAULT_MODEL,
) -> dict:
    """Strictly grades student's verification answers, outputs score 0..100, grade S..F, and new SRS cards for gaps."""
    mod = MODULES.get(module_code, MODULES[_DEFAUT])
    qa_pairs = []
    for i, q in enumerate(questions):
        ans = answers[i] if i < len(answers) else ""
        qa_pairs.append({
            "num": i + 1,
            "question": q.get("prompt", ""),
            "expected_key_points": q.get("key_points", []),
            "student_answer": ans,
        })

    system_prompt = (
        f"Tu es l'examinateur pour {module_code} ({mod['name']}).\n"
        f"Évalue SANS COMPLAISANCE les réponses de l'étudiant. Si une réponse est vide, hors-sujet ou du remplissage vague, mets 0-20% dessus.\n"
        f"Le score de focus OS de la session était de {round(focus_score, 1)}%.\n"
        f"Critère de validation : ai_score >= 65%.\n"
        f"Réponds UNIQUEMENT en JSON strict :\n"
        f'{{\n'
        f'  "ai_score": 0-100,\n'
        f'  "passed": true/false,\n'
        f'  "grade": "S"|"A"|"B"|"C"|"F",\n'
        f'  "verdict_system": "Bilan sobre et direct, tutoiement, 1-2 phrases",\n'
        f'  "per_question": [{{"num": 1, "score": 0-100, "feedback": "...", "model_answer": "..."}}],\n'
        f'  "weak_gaps": ["point manqué 1", "..."],\n'
        f'  "auto_flashcards": [{{"front": "Question flashcard ciblée sur la lacune", "back": "Réponse concise exacte"}}]\n'
        f'}}'
    )

    content, raw_usage = _call_chat_completions(
        model=model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"Créneau : {slot_title}\nRéponses :\n{json.dumps(qa_pairs, ensure_ascii=False)}"},
        ],
        max_tokens=1150,
        temperature=0.2,
        json_mode=True,
    )
    usage = _record_usage(model, f"verify_grade:{module_code}", raw_usage)
    result = _extract_json(content or "{}")
    result["usage"] = usage
    return result


def evaluate_feynman(
    module_code: str,
    concept_title: str,
    explanation: str,
    model: str = DEEPSEEK_DEFAULT_MODEL,
) -> dict:
    """Evaluates a free-text Feynman explanation against indexed course content."""
    chunks = search_chunks(module_code, concept_title, limit=4)
    system_prompt = (
        f"Tu es un évaluateur Feynman pour la première année ({module_code} — concept : {concept_title}).\n"
        f"L'étudiant tente d'expliquer ce concept de mémoire, sans notes.\n"
        f"Évalue sur 4 axes (0 à 100 chacun) : exactitude, completude, clarte_intuition, precision_examen.\n"
        f"Réponds UNIQUEMENT en JSON strict :\n"
        f'{{\n'
        f'  "overall_score": 0-100,\n'
        f'  "axes": {{"exactitude": 0, "completude": 0, "clarte_intuition": 0, "precision_examen": 0}},\n'
        f'  "strengths": ["..."],\n'
        f'  "missing_points": ["..."],\n'
        f'  "correction_express": "Explication modèle ultra-claire de niveau 18/20 en 5-8 lignes",\n'
        f'  "auto_flashcard": {{"front": "...", "back": "..."}}\n'
        f'}}\n\n'
        f"EXTRAITS COURS :\n{_format_rag_context(chunks)}"
    )
    content, raw_usage = _call_chat_completions(
        model=model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"Explication de l'étudiant :\n{explanation}"},
        ],
        max_tokens=950,
        temperature=0.2,
        json_mode=True,
    )
    usage = _record_usage(model, f"feynman:{module_code}", raw_usage)
    data = _extract_json(content or "{}")
    data["usage"] = usage
    return data


def grade_boss_exam(
    module_code: str,
    exam_title: str,
    questions: list[dict],
    answers: dict[str, str],
    model: str = DEEPSEEK_DEFAULT_MODEL,
) -> dict:
    """Grades a full Boss Raid exam on /20 with detailed barème and exam-ready corrections."""
    chunks = search_chunks(module_code, exam_title, limit=5)
    payload = [
        {
            "num": q["num"],
            "pts": q["pts"],
            "question": q["prompt"],
            "official_solution_ref": (q.get("solution_md") or "")[:900],
            "student_answer": answers.get(str(q["num"]), ""),
        }
        for q in questions
    ]
    system_prompt = (
        f"Tu es correcteur officiel d'examen de première année pour {module_code}.\n"
        f"Corrige cet examen blanc ({exam_title}) sur 20 points avec la rigueur d'un vrai jury universitaire.\n"
        f"Réponds UNIQUEMENT en JSON strict :\n"
        f'{{\n'
        f'  "score_20": 0.0-20.0,\n'
        f'  "boss_defeated": true/false (true si >= 12.0/20),\n'
        f'  "rank": "S"|"A"|"B"|"C"|"F",\n'
        f'  "summary": "Bilan global, tutoiement, 2-3 phrases",\n'
        f'  "questions": [{{"num": 1, "earned": 0.0, "max_pts": 5, "feedback": "...", "ideal_answer": "..."}}],\n'
        f'  "priority_fixes": ["..."],\n'
        f'  "auto_flashcards": [{{"front": "...", "back": "..."}}]\n'
        f'}}'
        f"\n\nEXTRAITS COURS :\n{_format_rag_context(chunks)}"
    )
    content, raw_usage = _call_chat_completions(
        model=model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
        ],
        max_tokens=1650,
        temperature=0.15,
        json_mode=True,
    )
    usage = _record_usage(model, f"boss_exam:{module_code}", raw_usage)
    data = _extract_json(content or "{}")
    data["usage"] = usage
    return data
