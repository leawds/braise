"""Charge le pack de chaque matière (packs/CODE.json) : axes, fiche, cartes, corrigés des examens blancs."""
from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

from .config import SCENARIOS_DIR
from .curriculum import MODULES
from .database import db

DEFAULT_FIFA_AXES: dict[str, list[dict[str, Any]]] = {
    c: [{"id": f"ax{i}", "short": f"AX{i}", "label": f"Axe {i}", "weight": 1.0} for i in range(1, 7)] for c in MODULES
}

# Cache: module_code -> (mtime_float, parsed_dict)
_PACK_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_SYNCED_FLASHCARDS_MTIME: dict[str, float] = {}


def _fallback_pack(module_code: str) -> dict[str, Any]:
    """Structured baseline pack when <MODULE>.json hasn't been dropped yet."""
    mod = MODULES.get(module_code, {})
    axes = DEFAULT_FIFA_AXES[module_code]
    bp = mod.get("battle_plan") or []
    traps = mod.get("high_yield_traps") or []
    roadmap = [
        {
            "order": i + 1,
            "step_id": f"{module_code.lower()}_default_s{i + 1}",
            "title": step,
            "duration_min": 60,
            "docs": [],
            "key_takeaways": [step],
            "linked_scenarios": [],
        }
        for i, step in enumerate(bp)
    ]
    return {
        "module_code": module_code,
        "version": 1,
        "pack_loaded": False,
        "pack_file": str(SCENARIOS_DIR / f"{module_code}.json"),
        "exam_strategy": {
            "overview": mod.get("exam_format") or f"Préparation structurée pour {module_code}.",
            "must_know_formulas_md": "",
            "top_traps": traps,
        },
        "fifa_axes": axes,
        "study_roadmap": roadmap,
        "scenarios": [],
        "exam_solutions": {},
        "flashcards": [],
    }


def _sync_pack_flashcards(module_code: str, mtime: float, flashcards: list[dict[str, Any]]) -> None:
    """Idempotently imports flashcards from a module JSON pack into SQLite FSRS."""
    if not flashcards or _SYNCED_FLASHCARDS_MTIME.get(module_code) == mtime:
        return
    now = time.time()
    with db() as conn:
        for fc in flashcards:
            front = (fc.get("front") or "").strip()
            back = (fc.get("back") or "").strip()
            if not front or not back:
                continue
            axis = (fc.get("axis") or "").strip() or None
            conn.execute(
                """
                INSERT OR IGNORE INTO srs_cards (module_code, concept_id, front, back, source, due_at)
                VALUES (?, ?, ?, ?, 'scenario_pack', ?)
                """,
                (module_code, axis, front, back, now),
            )
    _SYNCED_FLASHCARDS_MTIME[module_code] = mtime


def _parse_difficulty(val: Any) -> int:
    if isinstance(val, (int, float)):
        return max(1, min(5, int(round(val))))
    s = str(val or "").strip().lower()
    if s.isdigit():
        return max(1, min(5, int(s)))
    mapping = {
        "tres facile": 1, "très facile": 1, "easy": 1,
        "facile": 2,
        "moyen": 3, "moyenne": 3, "intermediaire": 3, "intermédiaire": 3, "medium": 3,
        "difficile": 4, "hard": 4, "avancé": 4, "avance": 4,
        "tres difficile": 5, "très difficile": 5, "expert": 5, "examen": 5, "boss": 5,
    }
    for k, v in mapping.items():
        if k in s:
            return v
    return 3


def _parse_num(val: Any, default: int) -> int:
    if isinstance(val, (int, float)):
        return int(round(val))
    s = "".join(ch for ch in str(val or "") if ch.isdigit())
    return int(s) if s else default


def _parse_float(val: Any, default: float) -> float:
    if isinstance(val, (int, float)):
        return float(val)
    try:
        return float(str(val or "").replace(",", ".").strip())
    except Exception:
        return default


def _normalize_scen_type(raw_type: Any) -> tuple[str, str]:
    """Returns (canonical_filter_bucket, display_label)."""
    label = str(raw_type or "TD").strip()
    low = label.lower()
    if any(k in low for k in ("annale", "exam", "rattrap", "contrôle", "controle")):
        return ("annale", label)
    if "tp" in low:
        return ("tp", label)
    if "td" in low:
        return ("td", label)
    if "cours" in low or "drill" in low:
        return ("cours", label)
    return ("td", label)


def _normalize_pack(module_code: str, raw: dict[str, Any], pack_path: Path) -> dict[str, Any]:
    """Normalizes external JSON pack into strict internal representation."""
    mod = MODULES.get(module_code, {})
    axes = raw.get("fifa_axes")
    if not isinstance(axes, list) or len(axes) != 6:
        axes = DEFAULT_FIFA_AXES[module_code]
    else:
        axes = [
            {
                "id": str(a.get("id") or f"ax{i + 1}"),
                "short": str(a.get("short") or f"AX{i + 1}")[:5].upper(),
                "label": str(a.get("label") or f"Axe {i + 1}"),
                "weight": _parse_float(a.get("weight"), 1.0),
            }
            for i, a in enumerate(axes)
        ]

    axis_ids = {a["id"] for a in axes}
    strategy_raw = raw.get("exam_strategy") or {}
    strategy = {
        "overview": str(strategy_raw.get("overview") or mod.get("exam_format") or ""),
        "must_know_formulas_md": str(strategy_raw.get("must_know_formulas_md") or ""),
        "top_traps": [str(x) for x in (strategy_raw.get("top_traps") or mod.get("high_yield_traps") or [])],
    }

    roadmap = []
    for idx, st in enumerate(raw.get("study_roadmap") or []):
        if not isinstance(st, dict):
            continue
        roadmap.append({
            "order": _parse_num(st.get("order"), idx + 1),
            "step_id": str(st.get("step_id") or f"{module_code.lower()}_s{idx + 1}"),
            "title": str(st.get("title") or f"Étape {idx + 1}"),
            "duration_min": _parse_num(st.get("duration_min"), 60),
            "docs": [str(d) for d in (st.get("docs") or [])],
            "key_takeaways": [str(k) for k in (st.get("key_takeaways") or [])],
            "linked_scenarios": [str(s) for s in (st.get("linked_scenarios") or [])],
        })
    roadmap.sort(key=lambda x: x["order"])

    scenarios = []
    for sidx, sc in enumerate(raw.get("scenarios") or []):
        if not isinstance(sc, dict):
            continue
        sc_id = str(sc.get("id") or f"{module_code.lower()}_sc{sidx + 1}")
        sc_axes = [str(a) for a in (sc.get("axes") or []) if str(a) in axis_ids]
        exercises = []
        sc_bucket, sc_type_label = _normalize_scen_type(sc.get("type"))
        for eidx, ex in enumerate(sc.get("exercises") or []):
            if not isinstance(ex, dict):
                continue
            ex_axes = [str(a) for a in (ex.get("axes") or sc_axes) if str(a) in axis_ids]
            exercises.append({
                "num": _parse_num(ex.get("num"), eidx + 1),
                "pts": _parse_float(ex.get("pts"), 0.0),
                "title": str(ex.get("title") or f"Exercice {eidx + 1}"),
                "axes": ex_axes or (sc_axes if sc_axes else [axes[0]["id"]]),
                "prompt_md": str(ex.get("prompt_md") or ""),
                "hint_md": str(ex.get("hint_md") or ""),
                "steps_md": str(ex.get("steps_md") or ""),
                "solution_md": str(ex.get("solution_md") or ""),
                "traps": [str(t) for t in (ex.get("traps") or [])],
            })
        scenarios.append({
            "id": sc_id,
            "module_code": module_code,
            "title": str(sc.get("title") or f"Scénario {sidx + 1}"),
            "type": sc_bucket,
            "type_label": sc_type_label,
            "source_doc": str(sc.get("source_doc") or ""),
            "difficulty": _parse_difficulty(sc.get("difficulty")),
            "duration_min": _parse_num(sc.get("duration_min"), 40),
            "axes": sc_axes or [axes[0]["id"]],
            "brief_md": str(sc.get("brief_md") or ""),
            "exercises": exercises,
        })

    exam_solutions = raw.get("exam_solutions") or {}
    if not isinstance(exam_solutions, dict):
        exam_solutions = {}

    flashcards = raw.get("flashcards") or []
    if not isinstance(flashcards, list):
        flashcards = []

    return {
        "module_code": module_code,
        "version": int(raw.get("version") or 2),
        "pack_loaded": True,
        "pack_file": str(pack_path),
        "pack_updated_at": time.strftime("%Y-%m-%d %H:%M", time.localtime(pack_path.stat().st_mtime)),
        "exam_strategy": strategy,
        "fifa_axes": axes,
        "study_roadmap": roadmap,
        "scenarios": scenarios,
        "exam_solutions": exam_solutions,
        "flashcards": flashcards,
    }


def load_module_pack(module_code: str, force: bool = False) -> dict[str, Any]:
    """Loads & caches `<MODULE>.json` from SCENARIOS_DIR with automatic mtime hot-reload."""
    code = module_code.upper()
    pack_path = SCENARIOS_DIR / f"{code}.json"
    if not pack_path.exists():
        _PACK_CACHE.pop(code, None)
        return _fallback_pack(code)

    mtime = pack_path.stat().st_mtime
    cached = _PACK_CACHE.get(code)
    if not force and cached and cached[0] == mtime:
        return cached[1]

    try:
        raw = json.loads(pack_path.read_text(encoding="utf-8"))
        pack = _normalize_pack(code, raw, pack_path)
        _PACK_CACHE[code] = (mtime, pack)
        _sync_pack_flashcards(code, mtime, pack["flashcards"])
        return pack
    except Exception as e:
        fb = _fallback_pack(code)
        fb["pack_error"] = f"JSON invalide dans {pack_path.name} : {e}"
        return fb


def get_all_packs_summary(force: bool = False) -> dict[str, dict[str, Any]]:
    """Returns lightweight summary for every exam module (for Scenarios hub & bootstrap)."""
    out: dict[str, dict[str, Any]] = {}
    with db() as conn:
        prog_rows = conn.execute(
            "SELECT scenario_id, exercise_num, module_code, status, self_score FROM scenario_progress"
        ).fetchall()
        rm_rows = conn.execute(
            "SELECT step_id, module_code, done FROM roadmap_progress"
        ).fetchall()

    prog_by_mod: dict[str, list[dict]] = {}
    for r in prog_rows:
        prog_by_mod.setdefault(r["module_code"], []).append(dict(r))
    rm_by_mod: dict[str, dict[str, bool]] = {}
    for r in rm_rows:
        rm_by_mod.setdefault(r["module_code"], {})[r["step_id"]] = bool(r["done"])

    for code in DEFAULT_FIFA_AXES:
        pack = load_module_pack(code, force=force)
        scenarios = pack["scenarios"]
        total_ex = sum(len(s["exercises"]) for s in scenarios)
        mod_prog = prog_by_mod.get(code, [])
        done_ex = sum(1 for p in mod_prog if (p["self_score"] or 0) >= 60 or p["status"] == "mastered")
        attempted_ex = len(mod_prog)
        rm_steps = pack["study_roadmap"]
        rm_done = sum(1 for s in rm_steps if rm_by_mod.get(code, {}).get(s["step_id"]))

        out[code] = {
            "module_code": code,
            "pack_loaded": pack["pack_loaded"],
            "pack_error": pack.get("pack_error"),
            "pack_updated_at": pack.get("pack_updated_at"),
            "scenarios_count": len(scenarios),
            "exercises_total": total_ex,
            "exercises_done": done_ex,
            "exercises_attempted": attempted_ex,
            "roadmap_total": len(rm_steps),
            "roadmap_done": rm_done,
            "exam_solutions_count": len(pack["exam_solutions"]),
            "fifa_axes": pack["fifa_axes"],
            "scenarios_preview": [
                {
                    "id": s["id"],
                    "title": s["title"],
                    "type": s["type"],
                    "difficulty": s["difficulty"],
                    "duration_min": s["duration_min"],
                    "exercises_count": len(s["exercises"]),
                    "axes": s["axes"],
                }
                for s in scenarios
            ],
        }
    return out


def enrich_exam_with_solutions(module_code: str, exam_dict: dict[str, Any]) -> dict[str, Any]:
    """Attaches hint_md, steps_md, and solution_md from pack exam_solutions onto exam questions."""
    pack = load_module_pack(module_code)
    sol_list = (pack.get("exam_solutions") or {}).get(exam_dict["id"]) or []
    by_num = {int(s.get("num", 0)): s for s in sol_list if isinstance(s, dict)}
    enriched_qs = []
    for q in exam_dict.get("questions") or []:
        q2 = dict(q)
        sol = by_num.get(int(q.get("num", 0)))
        if sol:
            q2["hint_md"] = sol.get("hint_md") or ""
            q2["steps_md"] = sol.get("steps_md") or ""
            q2["solution_md"] = sol.get("solution_md") or ""
            q2["has_solution"] = bool(q2["solution_md"])
        else:
            q2.setdefault("has_solution", bool(q2.get("solution_md")))
        enriched_qs.append(q2)
    exam_dict["questions"] = enriched_qs
    exam_dict["has_solutions"] = any(q.get("has_solution") for q in enriched_qs)
    return exam_dict
