"""Serveur local de Braise première année."""
from __future__ import annotations

import functools
import io
import json
import mimetypes
import os
import pathlib
import shutil
import threading
import time
from datetime import datetime
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import ajouts
from .cognitive_rpg import (
    award_xp,
    get_rpg_profile,
    review_srs_card,
)
from .config import (
    APP_ROOT,
    AUDIO_DIR,
    DEEPSEEK_DEFAULT_MODEL,
    PROGRAMME,
    SCENARIOS_DIR,
    load_deepseek_api_key,
    save_deepseek_api_key,
)
from .database import db, init_db
from .deepseek_engine import (
    check_live_balance,
    evaluate_feynman,
    generate_session_verification,
    get_usage_summary,
    grade_boss_exam,
    grade_session_verification,
    tutor_chat,
)
from .fifa_stats import compute_fifa_dashboard, compute_module_fifa, _planned_hours_by_module
from .focus_monitor import monitor
from .ingest import run_full_ingestion
from .scenarios import (
    enrich_exam_with_solutions,
    get_all_packs_summary,
    load_module_pack,
)

app = FastAPI(title="Braise", docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def _local_seulement(request, call_next):
    """L'app ne répond qu'à sa propre fenêtre : ni autre site, ni autre nom d'hôte."""
    hote = (request.headers.get("host") or "").rsplit(":", 1)[0]
    origine = request.headers.get("origin")
    site = request.headers.get("sec-fetch-site")
    if hote not in ("127.0.0.1", "localhost") or (origine and origine != f"http://{request.headers['host']}") or (site == "cross-site"):
        return JSONResponse({"detail": "Accès refusé"}, status_code=403)
    rep = await call_next(request)
    if not request.url.path.startswith(("/decors/", "/polices/")):
        rep.headers.setdefault("Cache-Control", "no-store")
    return rep


# Native window hooks registered by lanceur.py
_window_hooks: dict = {
    "set_fullscreen": None,
    "set_mode": None,
    "pill_show": None,
    "pill_toggle_card": None,
    "pill_drag_start": None,
    "pill_hover": None,
    "pill_get_mode": None,
    "pill_finish": None,
    "pill_open_main": None,
}
_pill_state = {"expanded": False}


def register_window_hooks(
    set_fullscreen=None,
    set_mode=None,
    reclaim=None,
    pill_show=None,
    pill_toggle_card=None,
    pill_drag_start=None,
    pill_hover=None,
    pill_get_mode=None,
    pill_finish=None,
    pill_open_main=None,
):
    _window_hooks["set_fullscreen"] = set_fullscreen
    _window_hooks["set_mode"] = set_mode
    _window_hooks["pill_show"] = pill_show
    _window_hooks["pill_toggle_card"] = pill_toggle_card
    _window_hooks["pill_drag_start"] = pill_drag_start
    _window_hooks["pill_hover"] = pill_hover
    _window_hooks["pill_get_mode"] = pill_get_mode
    _window_hooks["pill_finish"] = pill_finish
    _window_hooks["pill_open_main"] = pill_open_main
    if reclaim:
        monitor.set_reclaim_callback(reclaim)


def _appliquer_mode_fenetre(mode: str) -> None:
    fn = _window_hooks.get("set_mode")
    if fn:
        try:
            fn(mode)
            return
        except Exception:
            pass
    if mode == "sanctuaire":
        _plein_ecran(True)
    else:
        _plein_ecran(False)


def _plein_ecran(oui: bool, devant: bool = False) -> None:
    f = _window_hooks.get("set_fullscreen")
    if f:
        try:
            f(oui, devant)
        except Exception:
            pass


def _relire_cours() -> dict:
    r = run_full_ingestion()
    ajouts.ranger_documents()
    return r


@app.on_event("startup")
def _startup() -> None:
    ajouts.sauvegarder_base()
    init_db()
    ajouts.preparer()
    # Sync Focus v2 rules from SQLite
    with db() as conn:
        settings = {r["key"]: r["value"] for r in conn.execute("SELECT key, value FROM settings").fetchall()}
    monitor.load_rules_from_settings(settings)
    # Preload any available scenario packs + index courses in background
    threading.Thread(target=_relire_cours, daemon=True).start()


# ---------------------------------------------------------------------------
# Pydantic Models
# ---------------------------------------------------------------------------

class ObjectiveToggle(BaseModel):
    obj_id: str
    done: bool


class DayNoteUpdate(BaseModel):
    day_iso: str
    note: str


class ConfidenceUpdate(BaseModel):
    module_code: str
    confidence: int


class ConceptUpdate(BaseModel):
    concept_id: str
    mastery: Optional[float] = None
    notes: Optional[str] = None


class ScenarioExerciseSaveReq(BaseModel):
    scenario_id: str
    exercise_num: int
    module_code: str
    status: str = "in_progress"  # in_progress | partial | mastered | failed
    self_score: Optional[float] = None
    revealed_level: int = 0      # 0=none, 1=hint, 2=steps, 3=solution
    user_answer: str = ""
    axes: list[str] = []
    prompt_preview: Optional[str] = None
    solution_preview: Optional[str] = None


class RoadmapToggleReq(BaseModel):
    step_id: str
    module_code: str
    done: bool


class FocusStartReq(BaseModel):
    slot_id: Optional[str] = None
    module_code: str
    title: str
    planned_min: int = 50
    strictness: Optional[str] = None
    display_mode: Optional[str] = None  # libre | hud | sanctuaire
    allow_discord: Optional[bool] = None
    allow_ai_chats: Optional[bool] = None
    objectives: list[str] = []
    confidence_before: Optional[int] = None


class FocusModeUpdateReq(BaseModel):
    display_mode: Optional[str] = None
    strictness: Optional[str] = None
    allow_discord: Optional[bool] = None
    allow_ai_chats: Optional[bool] = None


class VerifyGenReq(BaseModel):
    session_id: int
    module_code: str
    slot_title: str
    objectives: list[str] = []
    model: str = DEEPSEEK_DEFAULT_MODEL


class VerifySubmitReq(BaseModel):
    session_id: int
    module_code: str
    slot_id: Optional[str] = None
    slot_title: str
    questions: list[dict]
    answers: list[str]
    confidence_before: int = 3
    objective_ids: list[str] = []
    self_scores: Optional[list[float]] = None
    model: str = DEEPSEEK_DEFAULT_MODEL


class TutorChatReq(BaseModel):
    message: str
    model: str = DEEPSEEK_DEFAULT_MODEL
    active_doc_hint: Optional[str] = None


class FeynmanReq(BaseModel):
    module_code: str
    concept_id: Optional[str] = None
    concept_title: str
    explanation: str
    confidence_before: int = 3
    model: str = DEEPSEEK_DEFAULT_MODEL


class SrsReviewReq(BaseModel):
    card_id: int
    rating: int  # 1..4


class SrsAddReq(BaseModel):
    module_code: str
    concept_id: Optional[str] = None
    front: str
    back: str


class ExamGradeReq(BaseModel):
    answers: dict[str, str]
    confidence_before: int = 3
    model: str = DEEPSEEK_DEFAULT_MODEL


class AutoNote(BaseModel):
    score_20: float


class DeepSeekSettingsReq(BaseModel):
    api_key: Optional[str] = None
    strictness: Optional[str] = None
    focus_display_mode: Optional[str] = None
    allow_discord: Optional[bool] = None
    allow_ai_chats: Optional[bool] = None
    custom_whitelist: Optional[list[str]] = None
    default_model: Optional[str] = None
    budget_usd: Optional[float] = None
    extra_distractions: Optional[list[str]] = None


# ---------------------------------------------------------------------------
# Bootstrap & Dashboard State
# ---------------------------------------------------------------------------

def _module_readiness(conn, code: str) -> dict:
    c_row = conn.execute(
        "SELECT COUNT(*) AS total, COALESCE(AVG(mastery), 0) AS avg_m, SUM(CASE WHEN mastery >= 70 THEN 1 ELSE 0 END) AS mastered FROM concepts WHERE module_code = ?",
        (code,),
    ).fetchone()
    d_row = conn.execute("SELECT COUNT(*) AS n FROM documents WHERE module_code = ?", (code,)).fetchone()
    v_row = conn.execute("SELECT COUNT(*) AS n FROM videos WHERE module_code = ?", (code,)).fetchone()
    s_row = conn.execute(
        "SELECT COALESCE(SUM(focused_sec), 0) AS sec, COUNT(*) AS sessions, COALESCE(AVG(ai_score), 0) AS avg_ai FROM focus_sessions WHERE module_code = ? AND validated = 1",
        (code,),
    ).fetchone()
    due_srs = conn.execute(
        "SELECT COUNT(*) AS n FROM srs_cards WHERE module_code = ? AND due_at <= ?",
        (code, time.time()),
    ).fetchone()
    ex_row = conn.execute(
        "SELECT COUNT(*) AS total, MAX(best_score) AS best FROM exams WHERE module_code = ?",
        (code,),
    ).fetchone()
    cal_rows = conn.execute(
        "SELECT predicted_conf, actual_score FROM calibration_log WHERE module_code = ? ORDER BY id DESC LIMIT 10",
        (code,),
    ).fetchall()

    cal_gap = None
    if cal_rows:
        cal_gap = round(
            sum((r["predicted_conf"] * 20.0 - r["actual_score"]) for r in cal_rows) / len(cal_rows), 1
        )

    avg_m = float(c_row["avg_m"] or 0.0)
    avg_ai = float(s_row["avg_ai"] or 0.0)
    best_exam = float(ex_row["best"]) * 5.0 if ex_row["best"] is not None else 0.0
    readiness = round(min(100.0, avg_m * 0.55 + avg_ai * 0.25 + best_exam * 0.20), 1)

    return {
        "concepts_total": int(c_row["total"] or 0),
        "concepts_mastered": int(c_row["mastered"] or 0),
        "avg_mastery": round(avg_m, 1),
        "readiness_score": readiness,
        "docs_count": int(d_row["n"] or 0),
        "videos_count": int(v_row["n"] or 0),
        "focused_sec": int(s_row["sec"] or 0),
        "validated_sessions": int(s_row["sessions"] or 0),
        "due_srs": int(due_srs["n"] or 0),
        "exams_count": int(ex_row["total"] or 0),
        "best_exam_20": ex_row["best"],
        "calibration_gap": cal_gap,
    }


@app.get("/api/bootstrap")
def api_bootstrap():
    packs_summary = get_all_packs_summary()
    fifa = compute_fifa_dashboard()

    with db() as conn:
        mods = []
        for r in conn.execute("SELECT * FROM modules ORDER BY CASE WHEN exam_date IS NULL THEN '9999' ELSE exam_date END").fetchall():
            m = dict(r)
            m["battle_plan"] = json.loads(m.pop("battle_plan_json"))
            m["high_yield_traps"] = json.loads(m.pop("traps_json"))
            m.update(_module_readiness(conn, m["code"]))
            mods.append(m)

        objs = {
            r["obj_id"]: {"done": bool(r["done"]), "verified_by_ai": bool(r["verified_by_ai"])}
            for r in conn.execute("SELECT obj_id, done, verified_by_ai FROM objective_progress").fetchall()
        }
        notes = {r["day_iso"]: r["note"] for r in conn.execute("SELECT day_iso, note FROM day_notes").fetchall()}
        slot_secs = {r["slot_id"]: int(r["seconds"]) for r in conn.execute("SELECT slot_id, seconds FROM slot_time").fetchall()}
        settings = {r["key"]: r["value"] for r in conn.execute("SELECT key, value FROM settings").fetchall()}
        audio_tracks = [dict(r) for r in conn.execute("SELECT * FROM audio_tracks ORDER BY category, title").fetchall()]
        due_srs_total = conn.execute("SELECT COUNT(*) FROM srs_cards WHERE due_at <= ?", (time.time(),)).fetchone()[0]
        recent_sessions = [
            dict(r)
            for r in conn.execute("SELECT * FROM focus_sessions ORDER BY id DESC LIMIT 15").fetchall()
        ]
        for s in recent_sessions:
            s["top_apps"] = json.loads(s.pop("top_apps_json") or "[]")
            s["distraction_log"] = json.loads(s.pop("distraction_log_json") or "[]")
        calibration = [
            dict(r)
            for r in conn.execute("SELECT * FROM calibration_log ORDER BY id DESC LIMIT 30").fetchall()
        ]

    return {
        "today": datetime.now().strftime("%Y-%m-%d"),
        "modules": mods,
        "schedule": ajouts.PLAN,
        "phases": ajouts.PHASES,
        "noms": ajouts.NOMS,
        "version": PROGRAMME["version"],
        "titre": PROGRAMME["titre"],
        "niveau": PROGRAMME["niveau"],
        "intro_plan": PROGRAMME["intro_plan"],
        "objectives": objs,
        "day_notes": notes,
        "slot_time": slot_secs,
        "rpg": get_rpg_profile(),
        "fifa": fifa,
        "packs_summary": packs_summary,
        "scenarios_dir": str(SCENARIOS_DIR),
        "focus_live": monitor.snapshot(),
        "api_usage": get_usage_summary(),
        "due_srs_total": due_srs_total,
        "audio_tracks": audio_tracks,
        "recent_sessions": recent_sessions,
        "calibration": calibration,
        "settings": settings,
    }


@app.get("/api/fifa")
def api_fifa():
    return compute_fifa_dashboard()


# ---------------------------------------------------------------------------
# Schedule, Objectives, Modules, Scenarios & Roadmap
# ---------------------------------------------------------------------------

@app.post("/api/objectives/toggle")
def api_toggle_objective(req: ObjectiveToggle):
    now_iso = datetime.now().isoformat(timespec="seconds")
    with db() as conn:
        premiere = not conn.execute("SELECT 1 FROM objective_progress WHERE obj_id = ?", (req.obj_id,)).fetchone()
        conn.execute(
            """
            INSERT INTO objective_progress (obj_id, done, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(obj_id) DO UPDATE SET done=excluded.done, updated_at=excluded.updated_at
            """,
            (req.obj_id, 1 if req.done else 0, now_iso),
        )
    xp = award_xp(15, "Objectif coché", None, {"dis": 1}) if req.done and premiere else None
    return {"ok": True, "xp": xp}


@app.post("/api/notes/save")
def api_save_note(req: DayNoteUpdate):
    with db() as conn:
        conn.execute("INSERT OR REPLACE INTO day_notes (day_iso, note) VALUES (?, ?)", (req.day_iso, req.note))
    return {"ok": True}


@app.post("/api/modules/confidence")
def api_set_confidence(req: ConfidenceUpdate):
    with db() as conn:
        conn.execute("UPDATE modules SET self_confidence = ? WHERE code = ?", (req.confidence, req.module_code))
    return {"ok": True}


@app.get("/api/modules/{code}")
def api_get_module(code: str):
    code = code.upper()
    pack = load_module_pack(code)
    planned_map = _planned_hours_by_module()

    with db() as conn:
        r = conn.execute("SELECT * FROM modules WHERE code = ?", (code,)).fetchone()
        if not r:
            raise HTTPException(404, "Module introuvable")
        mod = dict(r)
        mod["battle_plan"] = json.loads(mod.pop("battle_plan_json"))
        mod["high_yield_traps"] = json.loads(mod.pop("traps_json"))
        mod.update(_module_readiness(conn, code))

        concepts = [
            dict(x)
            for x in conn.execute("SELECT * FROM concepts WHERE module_code = ? ORDER BY rowid", (code,)).fetchall()
        ]
        docs = [
            dict(x)
            for x in conn.execute(
                "SELECT id, module_code, title, category, source, ext, pages, size_bytes, text_chars FROM documents WHERE module_code = ? ORDER BY category, title",
                (code,),
            ).fetchall()
        ]
        docs = ajouts.nettoyer_documents(docs, conn)
        videos = [
            dict(x)
            for x in conn.execute("SELECT * FROM videos WHERE module_code = ? ORDER BY id", (code,)).fetchall()
        ]
        exams = []
        for ex in conn.execute("SELECT * FROM exams WHERE module_code = ?", (code,)).fetchall():
            d = dict(ex)
            d["questions"] = json.loads(d.pop("questions_json"))
            d["last_feedback"] = json.loads(d.pop("last_feedback_json") or "null")
            d = enrich_exam_with_solutions(code, d)
            exams.append(d)
        tutor_history = [
            {**dict(x), "sources": json.loads(x["sources_json"] or "[]")}
            for x in conn.execute(
                "SELECT id, role, content, sources_json, created_at FROM tutor_messages WHERE module_code = ? ORDER BY id DESC LIMIT 30",
                (code,),
            ).fetchall()
        ][::-1]
        scenario_progress = {
            f"{x['scenario_id']}:{x['exercise_num']}": dict(x)
            for x in conn.execute("SELECT * FROM scenario_progress WHERE module_code = ?", (code,)).fetchall()
        }
        roadmap_progress = {
            x["step_id"]: bool(x["done"])
            for x in conn.execute("SELECT step_id, done FROM roadmap_progress WHERE module_code = ?", (code,)).fetchall()
        }
        slot_time_map = {
            x["slot_id"]: int(x["seconds"])
            for x in conn.execute("SELECT slot_id, seconds FROM slot_time").fetchall()
        }
        mod_fifa = compute_module_fifa(conn, code, planned_map.get(code, 6.0), slot_time_map)

    return {
        "module": mod,
        "pack": pack,
        "fifa": mod_fifa,
        "scenario_progress": scenario_progress,
        "roadmap_progress": roadmap_progress,
        "concepts": concepts,
        "documents": docs,
        "videos": videos,
        "exams": exams,
        "tutor_history": tutor_history,
    }


@app.post("/api/scenarios/reload")
def api_reload_scenarios():
    summary = get_all_packs_summary(force=True)
    return {"ok": True, "packs_summary": summary, "fifa": compute_fifa_dashboard()}


@app.post("/api/scenarios/exercise/save")
def api_save_scenario_exercise(req: ScenarioExerciseSaveReq):
    code = req.module_code.upper()
    now_iso = datetime.now().isoformat(timespec="seconds")
    created_card = 0
    xp = None

    with db() as conn:
        prev = conn.execute(
            "SELECT status, self_score FROM scenario_progress WHERE scenario_id = ? AND exercise_num = ?",
            (req.scenario_id, req.exercise_num),
        ).fetchone()
        conn.execute(
            """
            INSERT INTO scenario_progress (scenario_id, exercise_num, module_code, status, self_score, revealed_level, user_answer, axes_json, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(scenario_id, exercise_num) DO UPDATE SET
                status=excluded.status,
                self_score=COALESCE(excluded.self_score, scenario_progress.self_score),
                revealed_level=MAX(scenario_progress.revealed_level, excluded.revealed_level),
                user_answer=excluded.user_answer,
                axes_json=excluded.axes_json,
                updated_at=excluded.updated_at
            """,
            (
                req.scenario_id,
                req.exercise_num,
                code,
                req.status,
                req.self_score,
                req.revealed_level,
                req.user_answer,
                json.dumps(req.axes, ensure_ascii=False),
                now_iso,
            ),
        )
        # Auto-create a targeted FSRS card if the student marked this exercise failed/weak
        if req.self_score is not None and req.self_score < 60 and req.prompt_preview and req.solution_preview:
            ax = req.axes[0] if req.axes else None
            cur = conn.execute(
                """
                INSERT OR IGNORE INTO srs_cards (module_code, concept_id, front, back, source, due_at)
                VALUES (?, ?, ?, ?, 'scenario_gap', ?)
                """,
                (code, ax, req.prompt_preview[:240], req.solution_preview[:480], time.time()),
            )
            created_card = cur.rowcount

        slot_time_map = {
            x["slot_id"]: int(x["seconds"])
            for x in conn.execute("SELECT slot_id, seconds FROM slot_time").fetchall()
        }
        mod_fifa = compute_module_fifa(conn, code, _planned_hours_by_module().get(code, 6.0), slot_time_map)

    if req.self_score is not None and (not prev or prev["self_score"] is None):
        pts = 35 if req.self_score >= 80 else (20 if req.self_score >= 50 else 10)
        xp = award_xp(pts, f"Exercice scénario {code}", code, {"pra": 2 if req.self_score >= 70 else 1, "int": 1})

    return {"ok": True, "fifa": mod_fifa, "xp": xp, "auto_card_created": created_card}


@app.post("/api/roadmap/toggle")
def api_toggle_roadmap(req: RoadmapToggleReq):
    code = req.module_code.upper()
    now_iso = datetime.now().isoformat(timespec="seconds")
    with db() as conn:
        prev = conn.execute("SELECT done FROM roadmap_progress WHERE step_id = ?", (req.step_id,)).fetchone()
        conn.execute(
            """
            INSERT INTO roadmap_progress (step_id, module_code, done, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(step_id) DO UPDATE SET done=excluded.done, updated_at=excluded.updated_at
            """,
            (req.step_id, code, 1 if req.done else 0, now_iso),
        )
    xp = award_xp(25, f"Étape parcours {code}", code, {"int": 1, "dis": 1}) if req.done and (not prev or not prev["done"]) else None
    return {"ok": True, "xp": xp}


@app.post("/api/concepts/update")
def api_update_concept(req: ConceptUpdate):
    with db() as conn:
        if req.mastery is not None:
            conn.execute(
                "UPDATE concepts SET mastery = ?, last_verified_at = ? WHERE id = ?",
                (max(0.0, min(100.0, req.mastery)), datetime.now().isoformat(timespec="seconds"), req.concept_id),
            )
        if req.notes is not None:
            conn.execute("UPDATE concepts SET notes = ? WHERE id = ?", (req.notes, req.concept_id))
    return {"ok": True}


@app.post("/api/videos/{vid_id}/watched")
def api_mark_video(vid_id: int, watched: bool = True):
    with db() as conn:
        v = conn.execute("SELECT module_code FROM videos WHERE id = ?", (vid_id,)).fetchone()
        conn.execute("UPDATE videos SET watched = ? WHERE id = ?", (1 if watched else 0, vid_id))
    xp = award_xp(25, "Vidéo regardée", v["module_code"] if v else None, {"int": 1}) if watched else None
    return {"ok": True, "xp": xp}


# ---------------------------------------------------------------------------
# Inline Document / PDF / HTML / Audio File Streaming
# ---------------------------------------------------------------------------

@app.get("/api/files/{doc_id}")
def api_serve_document(doc_id: int):
    with db() as conn:
        row = conn.execute("SELECT file_path, ext, title FROM documents WHERE id = ?", (doc_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Document introuvable")
    fp = pathlib.Path(row["file_path"])
    if not fp.exists():
        raise HTTPException(404, "Fichier absent sur le disque")
    mime, _ = mimetypes.guess_type(str(fp))
    if fp.suffix.lower() in (".html", ".htm"):
        mime = "text/html; charset=utf-8"
    return FileResponse(
        str(fp),
        media_type=mime or "application/octet-stream",
        headers={"Content-Disposition": f'inline; filename="{fp.name}"'},
    )


@functools.lru_cache(maxsize=400)
def _vignette(chemin: str) -> bytes:
    from PIL import Image, ImageOps

    with Image.open(chemin) as im:
        im.draft("RGB", (480, 640))
        im = ImageOps.exif_transpose(im).convert("RGB")
        im.thumbnail((300, 400))
        b = io.BytesIO()
        im.save(b, "JPEG", quality=78)
    return b.getvalue()


@app.get("/api/files/{doc_id}/vignette")
def api_vignette(doc_id: int):
    with db() as conn:
        r = conn.execute("SELECT file_path FROM documents WHERE id = ?", (doc_id,)).fetchone()
    try:
        return Response(_vignette(r["file_path"]), media_type="image/jpeg")
    except Exception:
        raise HTTPException(404, "Pas d'aperçu")


@app.get("/api/files/{doc_id}/text")
def api_document_text(doc_id: int):
    with db() as conn:
        doc = conn.execute("SELECT id, title, module_code, ext, pages FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not doc:
            raise HTTPException(404, "Document introuvable")
        chunks = conn.execute(
            "SELECT page_num, content FROM doc_chunks WHERE doc_id = ? ORDER BY page_num, rowid LIMIT 60",
            (doc_id,),
        ).fetchall()
    return {
        "doc": dict(doc),
        "pages": [{"page": r["page_num"], "content": r["content"]} for r in chunks],
    }


@app.post("/api/vault/reindex")
def api_reindex():
    res = _relire_cours()
    packs = get_all_packs_summary(force=True)
    return {**res, "packs_loaded": sum(1 for v in packs.values() if v["pack_loaded"])}


@app.post("/api/files/open-scenarios-folder")
def api_open_scenarios_folder():
    SCENARIOS_DIR.mkdir(parents=True, exist_ok=True)
    os.startfile(str(SCENARIOS_DIR))
    return {"ok": True}


# ---------------------------------------------------------------------------
# Local audio tracks
# ---------------------------------------------------------------------------

@app.get("/api/audio/stream/{file_name}")
def api_stream_audio(file_name: str):
    safe = pathlib.Path(file_name).name
    fp = AUDIO_DIR / safe
    if not fp.exists():
        raise HTTPException(404, "Piste audio introuvable")
    ext = fp.suffix.lower()
    mime = {".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".webm": "audio/webm", ".ogg": "audio/ogg"}.get(ext, "audio/mpeg")
    return FileResponse(str(fp), media_type=mime)


# ---------------------------------------------------------------------------
# Focus v2 Session (Libre / Mini-HUD / Sanctuaire) & Verification Gate
# ---------------------------------------------------------------------------

@app.post("/api/focus/start")
def api_focus_start(req: FocusStartReq):
    arreter_session()
    with db() as conn:
        settings = {r["key"]: r["value"] for r in conn.execute("SELECT key, value FROM settings").fetchall()}
        strictness = req.strictness or settings.get("strictness") or "coop"
        display_mode = req.display_mode or settings.get("focus_display_mode") or "pill"
        if display_mode == "hud":
            display_mode = "pill"
        allow_discord = req.allow_discord if req.allow_discord is not None else (settings.get("allow_discord", "1") != "0")
        allow_ai_chats = req.allow_ai_chats if req.allow_ai_chats is not None else (settings.get("allow_ai_chats", "1") != "0")

        cur = conn.execute(
            """
            INSERT INTO focus_sessions (slot_id, module_code, title, strictness, started_at, planned_sec, confidence_before)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                req.slot_id,
                req.module_code,
                req.title,
                strictness,
                datetime.now().isoformat(timespec="seconds"),
                req.planned_min * 60,
                req.confidence_before,
            ),
        )
        sid = cur.lastrowid

    snap = monitor.start(
        session_id=sid,
        slot_id=req.slot_id,
        module_code=req.module_code,
        title=req.title,
        planned_sec=req.planned_min * 60,
        strictness=strictness,
        display_mode=display_mode,
        allow_discord=allow_discord,
        allow_ai_chats=allow_ai_chats,
    )
    _pill_state["expanded"] = False
    _appliquer_mode_fenetre(display_mode)
    return {"session_id": sid, "focus": snap}


@app.post("/api/focus/mode")
def api_focus_mode(req: FocusModeUpdateReq):
    dm = "pill" if req.display_mode == "hud" else req.display_mode
    monitor.update_rules(
        strictness=req.strictness,
        display_mode=dm,
        allow_discord=req.allow_discord,
        allow_ai_chats=req.allow_ai_chats,
    )
    if dm:
        if dm != "pill":
            _pill_state["expanded"] = False
        _appliquer_mode_fenetre(dm)
    return {"ok": True, "focus": monitor.snapshot()}


class PillToggleReq(BaseModel):
    expanded: Optional[bool] = None


@app.get("/api/pill/state")
def api_pill_state():
    snap = monitor.snapshot()
    objs_out = []
    if snap.get("slot_id"):
        try:
            d_str, idx_str = str(snap["slot_id"]).split("/")
            day = next((x for x in ajouts.PLAN if x["d"] == d_str), None)
            slot = day["s"][int(idx_str)] if day else None
            if slot and slot.get("o"):
                with db() as conn:
                    done_map = {
                        r["obj_id"]: bool(r["done"])
                        for r in conn.execute("SELECT obj_id, done FROM objective_progress").fetchall()
                    }
                for k, text in enumerate(slot["o"]):
                    oid = f"{d_str}/{idx_str}/{k}"
                    objs_out.append({"id": oid, "text": text, "done": done_map.get(oid, False)})
        except Exception:
            pass
    mode_fn = _window_hooks.get("pill_get_mode")
    pill_mode = mode_fn() if mode_fn else ("card" if _pill_state["expanded"] else "compact")
    return {"focus": snap, "expanded": _pill_state["expanded"], "mode": pill_mode, "objectives": objs_out}


@app.post("/api/pill/hover")
def api_pill_hover(active: bool = Query(True)):
    fn = _window_hooks.get("pill_hover")
    if fn:
        try:
            fn(bool(active))
        except Exception:
            pass
    return {"ok": True, "active": bool(active)}


@app.post("/api/pill/toggle-card")
def api_pill_toggle_card(req: PillToggleReq):
    new_exp = (not _pill_state["expanded"]) if req.expanded is None else bool(req.expanded)
    _pill_state["expanded"] = new_exp
    fn = _window_hooks.get("pill_toggle_card")
    if fn:
        try:
            fn(new_exp)
        except Exception:
            pass
    return {"ok": True, "expanded": new_exp}


@app.post("/api/pill/drag-start")
def api_pill_drag_start():
    fn = _window_hooks.get("pill_drag_start")
    if fn:
        try:
            fn()
        except Exception:
            pass
    return {"ok": True}


@app.post("/api/pill/open-main")
def api_pill_open_main():
    fn = _window_hooks.get("pill_open_main")
    if fn:
        try:
            fn()
        except Exception:
            pass
    return {"ok": True}


@app.post("/api/pill/finish")
def api_pill_finish():
    fn = _window_hooks.get("pill_finish")
    if fn:
        try:
            fn()
        except Exception:
            pass
    return {"ok": True}


@app.post("/api/window/mode")
def api_window_mode(mode: str = Query("pill")):
    if mode == "hud":
        mode = "pill"
    if mode not in ("pill", "libre", "sanctuaire"):
        raise HTTPException(400, "Mode invalide")
    monitor.update_rules(display_mode=mode)
    _appliquer_mode_fenetre(mode)
    return {"ok": True, "mode": mode}


@app.get("/api/focus/status")
def api_focus_status():
    return monitor.snapshot()


@app.post("/api/focus/pause")
def api_focus_pause():
    return monitor.pause_toggle()


@app.post("/api/focus/verify/start")
def api_verify_start(req: VerifyGenReq):
    snap = monitor.snapshot()
    if snap.get("active") and not snap.get("paused"):
        monitor.pause_toggle()
    # Always hide pill / exit fullscreen so verification modal is cleanly focused
    if snap.get("display_mode") in ("pill", "hud", "sanctuaire"):
        _pill_state["expanded"] = False
        _appliquer_mode_fenetre("libre")
    try:
        res = generate_session_verification(req.module_code, req.slot_title, req.objectives, req.model)
        return {"ok": True, **res, "focus": monitor.snapshot()}
    except Exception as e:
        with db() as conn:
            c_rows = conn.execute(
                "SELECT id, title, summary FROM concepts WHERE module_code = ? ORDER BY mastery ASC LIMIT 3",
                (req.module_code,),
            ).fetchall()
        fallback_qs = [
            {
                "id": i + 1,
                "type": "recall",
                "concept_id": r["id"],
                "prompt": f"Explique de mémoire : {r['title']}. Donne la définition, puis la formule ou l’étape clé.",
                "key_points": [r["summary"]],
            }
            for i, r in enumerate(c_rows)
        ]
        return {"ok": False, "error": str(e), "questions": fallback_qs, "offline_fallback": True, "focus": monitor.snapshot()}


@app.post("/api/focus/verify/submit")
def api_verify_submit(req: VerifySubmitReq):
    snap = monitor.snapshot()
    if not snap["active"] or snap["session_id"] != req.session_id:
        raise HTTPException(409, "Cette session est déjà terminée.")

    focus_score = float(snap.get("focus_score", 100.0))
    focused_sec = int(round(snap.get("focused_sec", 0)))
    actual_sec = int(round(snap.get("elapsed_sec", 0)))
    distracted_sec = int(round(snap.get("distracted_sec", 0)))
    strikes = int(snap.get("distraction_strikes", 0))

    auto = req.self_scores is not None
    if auto:
        notes = [max(0.0, min(100.0, s)) for s in req.self_scores]
        moy = round(sum(notes) / max(1, len(notes)), 1)
        graded = {
            "ai_score": moy,
            "passed": moy >= 65,
            "grade": "A" if moy >= 85 else "B" if moy >= 65 else "C" if moy >= 45 else "F",
            "verdict_system": "",
            "per_question": [{"num": k + 1, "score": n} for k, n in enumerate(notes)],
            "auto_flashcards": [
                {"front": q.get("prompt", ""), "back": " ".join(q.get("key_points") or [])}
                for q, n in zip(req.questions, notes) if n < 60
            ],
        }
    else:
        try:
            graded = grade_session_verification(
                req.module_code, req.slot_title, req.questions, req.answers, focus_score, req.model
            )
        except Exception as e:
            raise HTTPException(502, f"La correction n’a pas pu se faire : {e}")
    monitor.stop()
    _appliquer_mode_fenetre("libre")

    ai_score = float(graded.get("ai_score", 0.0))
    passed = bool(graded.get("passed", ai_score >= 65.0))
    grade = graded.get("grade", "B" if passed else "F")

    base_xp = max(40, int(focused_sec / 60) * 3)
    quality_bonus = int((ai_score / 100.0) * 120) + int((focus_score / 100.0) * 60)
    strike_penalty = strikes * 14
    xp_total = max(20, base_xp + quality_bonus - strike_penalty) if passed else max(15, int(base_xp * 0.4))

    now_iso = datetime.now().isoformat(timespec="seconds")
    with db() as conn:
        conn.execute(
            """
            UPDATE focus_sessions
            SET ended_at=?, actual_sec=?, focused_sec=?, distracted_sec=?,
                focus_score=?, distraction_strikes=?, ai_score=?, ai_grade=?,
                confidence_before=?, validated=?, xp_earned=?,
                top_apps_json=?, distraction_log_json=?, verification_json=?
            WHERE id=?
            """,
            (
                now_iso,
                actual_sec,
                focused_sec,
                distracted_sec,
                focus_score,
                strikes,
                ai_score,
                grade,
                req.confidence_before,
                1 if passed else 0,
                xp_total,
                json.dumps(snap.get("top_apps", []), ensure_ascii=False),
                json.dumps(snap.get("distraction_log", []), ensure_ascii=False),
                json.dumps(graded, ensure_ascii=False),
                req.session_id,
            ),
        )
        if req.slot_id:
            conn.execute(
                """
                INSERT INTO slot_time (slot_id, seconds) VALUES (?, ?)
                ON CONFLICT(slot_id) DO UPDATE SET seconds = seconds + excluded.seconds
                """,
                (req.slot_id, actual_sec),
            )
        conn.execute(
            "INSERT INTO calibration_log (module_code, predicted_conf, actual_score, context, created_at) VALUES (?, ?, ?, ?, ?)",
            (req.module_code, req.confidence_before, ai_score, req.slot_title, now_iso),
        )
        ajouts.noter_notions(conn, req.module_code, req.questions, [float(x.get("score", ai_score)) for x in graded.get("per_question") or []])
        if passed:
            conn.execute("UPDATE rpg_state SET total_sessions = total_sessions + 1 WHERE id = 1")
            for oid in req.objective_ids:
                conn.execute(
                    """
                    INSERT INTO objective_progress (obj_id, done, verified_by_ai, updated_at)
                    VALUES (?, 1, 1, ?)
                    ON CONFLICT(obj_id) DO UPDATE SET done=1, verified_by_ai=1, updated_at=excluded.updated_at
                    """,
                    (oid, now_iso),
                )

        created_cards = sum(
            ajouts.carte(conn, req.module_code, fc.get("front"), fc.get("back"), "session")
            for fc in graded.get("auto_flashcards") or []
        )

    xp_info = award_xp(
        xp_total,
        f"Session {req.module_code}, {round(ai_score)} % de réussite",
        req.module_code,
        {
            "int": 2 if ai_score >= 75 else 1,
            "dis": 3 if strikes == 0 and focus_score >= 90 else (1 if passed else 0),
            "end": max(1, int(focused_sec / 1800)),
        },
    )

    return {
        "graded": graded,
        "focus_summary": snap,
        "passed": passed,
        "xp": xp_info,
        "auto_flashcards_created": created_cards,
    }


@app.post("/api/focus/abort")
def api_focus_abort(session_id: int = Query(...)):
    return arreter_session(session_id)


def arreter_session(session_id: Optional[int] = None) -> dict:
    """Arrête sans vérification. Le temps travaillé est gardé."""
    snap = monitor.snapshot()
    if not snap["active"] or (session_id is not None and snap["session_id"] != session_id):
        return {"ok": False, "focus": snap}
    monitor.stop()
    _appliquer_mode_fenetre("libre")
    with db() as conn:
        conn.execute(
            """
            UPDATE focus_sessions
            SET ended_at=?, actual_sec=?, focused_sec=?, distracted_sec=?, focus_score=?, distraction_strikes=?,
                top_apps_json=?, validated=0
            WHERE id=?
            """,
            (
                datetime.now().isoformat(timespec="seconds"),
                int(snap["elapsed_sec"]),
                int(snap["focused_sec"]),
                int(snap["distracted_sec"]),
                float(snap["focus_score"]),
                int(snap["distraction_strikes"]),
                json.dumps(snap["top_apps"], ensure_ascii=False),
                snap["session_id"],
            ),
        )
        if snap["slot_id"]:
            conn.execute(
                "INSERT INTO slot_time (slot_id, seconds) VALUES (?, ?) ON CONFLICT(slot_id) DO UPDATE SET seconds = seconds + excluded.seconds",
                (snap["slot_id"], int(snap["elapsed_sec"])),
            )
    return {"ok": True, "focus": snap}


@app.post("/api/files/{doc_id}/ouvrir")
def api_ouvrir_document(doc_id: int):
    with db() as conn:
        r = conn.execute("SELECT file_path FROM documents WHERE id = ?", (doc_id,)).fetchone()
    if not r or not pathlib.Path(r["file_path"]).exists():
        raise HTTPException(404, "Fichier introuvable")
    os.startfile(r["file_path"])
    return {"ok": True}


# ---------------------------------------------------------------------------
# Per-Module AI Tutor, Feynman Arena & Boss Raid Exam Grader
# ---------------------------------------------------------------------------

@app.post("/api/tutor/{module_code}/chat")
def api_tutor_chat(module_code: str, req: TutorChatReq):
    code = module_code.upper()
    with db() as conn:
        history = [
            dict(r)
            for r in conn.execute(
                "SELECT role, content FROM tutor_messages WHERE module_code = ? ORDER BY id DESC LIMIT 10",
                (code,),
            ).fetchall()
        ][::-1]
    try:
        res = tutor_chat(code, req.message, history, req.model, req.active_doc_hint)
    except Exception as e:
        raise HTTPException(400, str(e))

    now_iso = datetime.now().isoformat(timespec="seconds")
    with db() as conn:
        conn.execute(
            "INSERT INTO tutor_messages (module_code, role, content, sources_json, created_at) VALUES (?, 'user', ?, '[]', ?)",
            (code, req.message, now_iso),
        )
        conn.execute(
            "INSERT INTO tutor_messages (module_code, role, content, sources_json, created_at) VALUES (?, 'assistant', ?, ?, ?)",
            (code, res["reply"], json.dumps(res["sources"], ensure_ascii=False), now_iso),
        )
    award_xp(8, f"Question au tuteur, {code}", code, {"int": 1})
    return res


@app.delete("/api/tutor/{module_code}/history")
def api_tutor_clear(module_code: str):
    with db() as conn:
        conn.execute("DELETE FROM tutor_messages WHERE module_code = ?", (module_code.upper(),))
    return {"ok": True}


@app.post("/api/feynman/evaluate")
def api_feynman(req: FeynmanReq):
    try:
        res = evaluate_feynman(req.module_code.upper(), req.concept_title, req.explanation, req.model)
    except Exception as e:
        raise HTTPException(400, str(e))

    score = float(res.get("overall_score", 0))
    now_iso = datetime.now().isoformat(timespec="seconds")
    with db() as conn:
        conn.execute(
            "INSERT INTO calibration_log (module_code, predicted_conf, actual_score, context, created_at) VALUES (?, ?, ?, ?, ?)",
            (req.module_code.upper(), req.confidence_before, score, f"Feynman: {req.concept_title}", now_iso),
        )
        if req.concept_id:
            conn.execute(
                "UPDATE concepts SET mastery = MAX(mastery, ?), verified_count = verified_count + 1, last_verified_at = ? WHERE id = ?",
                (round(score, 1), now_iso, req.concept_id),
            )
        fc = res.get("auto_flashcard") or {}
        if fc.get("front") and fc.get("back") and score < 85:
            conn.execute(
                "INSERT OR IGNORE INTO srs_cards (module_code, concept_id, front, back, source, due_at) VALUES (?, ?, ?, ?, 'feynman', ?)",
                (req.module_code.upper(), req.concept_id, fc["front"], fc["back"], time.time()),
            )
    xp = award_xp(
        int(35 + score * 0.6),
        f"Notion expliquée, {req.module_code}",
        req.module_code.upper(),
        {"int": 2, "mem": 1},
    )
    return {**res, "xp": xp}


@app.get("/api/exams")
def api_list_exams():
    with db() as conn:
        rows = []
        for ex in conn.execute("SELECT * FROM exams ORDER BY module_code").fetchall():
            d = dict(ex)
            d["questions"] = json.loads(d.pop("questions_json"))
            d["last_feedback"] = json.loads(d.pop("last_feedback_json") or "null")
            d = enrich_exam_with_solutions(d["module_code"], d)
            rows.append(d)
    return {"exams": rows}


@app.post("/api/exams/{exam_id}/grade")
def api_grade_exam(exam_id: str, req: ExamGradeReq):
    with db() as conn:
        ex = conn.execute("SELECT * FROM exams WHERE id = ?", (exam_id,)).fetchone()
        if not ex:
            raise HTTPException(404, "Examen introuvable")
        d = dict(ex)
        d["questions"] = json.loads(d["questions_json"])
        d = enrich_exam_with_solutions(d["module_code"], d)
        qs = d["questions"]

    try:
        res = grade_boss_exam(ex["module_code"], ex["title"], qs, req.answers, req.model)
    except Exception as e:
        raise HTTPException(400, str(e))

    score_20 = float(res.get("score_20", 0.0))
    defeated = bool(res.get("boss_defeated", score_20 >= 12.0))
    now_iso = datetime.now().isoformat(timespec="seconds")

    with db() as conn:
        prev_best = ex["best_score"]
        new_best = max(prev_best, score_20) if prev_best is not None else score_20
        conn.execute(
            "UPDATE exams SET best_score=?, attempts=attempts+1, last_feedback_json=? WHERE id=?",
            (new_best, json.dumps(res, ensure_ascii=False), exam_id),
        )
        conn.execute(
            "INSERT INTO calibration_log (module_code, predicted_conf, actual_score, context, created_at) VALUES (?, ?, ?, ?, ?)",
            (ex["module_code"], req.confidence_before, score_20 * 5.0, f"Examen blanc : {ex['title']}", now_iso),
        )
        if defeated and (prev_best is None or prev_best < 12.0):
            conn.execute("UPDATE rpg_state SET bosses_cleared = bosses_cleared + 1 WHERE id = 1")
        for fc in res.get("auto_flashcards") or []:
            if fc.get("front") and fc.get("back"):
                conn.execute(
                    "INSERT OR IGNORE INTO srs_cards (module_code, front, back, source, due_at) VALUES (?, ?, ?, 'boss_gap', ?)",
                    (ex["module_code"], fc["front"], fc["back"], time.time()),
                )

    xp = award_xp(
        int(180 + score_20 * 15) if defeated else int(60 + score_20 * 5),
        f"Examen blanc {ex['module_code']}, {score_20:.1f}/20",
        ex["module_code"],
        {"pra": 3 if defeated else 1, "int": 2},
    )
    return {**res, "xp": xp}


@app.post("/api/exams/{exam_id}/auto")
def api_auto_note(exam_id: str, req: AutoNote):
    n = max(0.0, min(20.0, req.score_20))
    with db() as conn:
        row = conn.execute("SELECT module_code FROM exams WHERE id = ?", (exam_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Examen introuvable")
        conn.execute(
            "UPDATE exams SET best_score = MAX(COALESCE(best_score, 0), ?), attempts = attempts + 1 WHERE id = ?",
            (n, exam_id),
        )
    award_xp(int(50 + n * 6), f"Auto-correction examen {row['module_code']}, {n:.1f}/20", row["module_code"], {"pra": 2})
    return {"ok": True, "score_20": n}


# ---------------------------------------------------------------------------
# Exam-Horizon FSRS Spaced Repetition
# ---------------------------------------------------------------------------

@app.get("/api/srs/due")
def api_srs_due(module_code: Optional[str] = None, limit: int = 30):
    now = time.time()
    with db() as conn:
        if module_code and module_code != "ALL":
            rows = conn.execute(
                """
                SELECT c.*, m.exam_date, m.accent
                FROM srs_cards c
                LEFT JOIN modules m ON m.code = c.module_code
                WHERE c.module_code = ? AND c.due_at <= ?
                ORDER BY c.lapses DESC, c.due_at ASC
                LIMIT ?
                """,
                (module_code.upper(), now, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT c.*, m.exam_date, m.accent
                FROM srs_cards c
                LEFT JOIN modules m ON m.code = c.module_code
                WHERE c.due_at <= ?
                ORDER BY CASE WHEN m.exam_date IS NULL THEN '9999' ELSE m.exam_date END ASC, c.lapses DESC, c.due_at ASC
                LIMIT ?
                """,
                (now, limit),
            ).fetchall()
        total_cards = conn.execute("SELECT COUNT(*) FROM srs_cards").fetchone()[0]
    return {"cards": [dict(r) for r in rows], "total_cards": total_cards}


@app.post("/api/srs/review")
def api_srs_review(req: SrsReviewReq):
    try:
        return review_srs_card(req.card_id, req.rating)
    except Exception as e:
        raise HTTPException(400, str(e))


@app.post("/api/srs/add")
def api_srs_add(req: SrsAddReq):
    with db() as conn:
        cur = conn.execute(
            "INSERT OR IGNORE INTO srs_cards (module_code, concept_id, front, back, source, due_at) VALUES (?, ?, ?, ?, 'manual', ?)",
            (req.module_code.upper(), req.concept_id, req.front.strip(), req.back.strip(), time.time()),
        )
    return {"ok": True, "created": cur.rowcount > 0}


# ---------------------------------------------------------------------------
# Settings & DeepSeek / Focus v2 Configuration
# ---------------------------------------------------------------------------

@app.get("/api/settings/deepseek/balance")
def api_deepseek_balance():
    return check_live_balance()


@app.post("/api/settings/deepseek")
def api_update_settings(req: DeepSeekSettingsReq):
    balance_res = None
    if req.api_key is not None and req.api_key.strip():
        save_deepseek_api_key(req.api_key.strip())
        balance_res = check_live_balance(req.api_key.strip())

    with db() as conn:
        if req.strictness in ("coop", "balanced", "hardcore", "chill"):
            norm = "coop" if req.strictness == "chill" else req.strictness
            conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('strictness', ?)", (norm,))
            monitor.update_rules(strictness=norm)
        if req.focus_display_mode in ("pill", "libre", "hud", "sanctuaire"):
            norm_dm = "pill" if req.focus_display_mode == "hud" else req.focus_display_mode
            conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('focus_display_mode', ?)", (norm_dm,))
            monitor.update_rules(display_mode=norm_dm)
        if req.allow_discord is not None:
            conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('allow_discord', ?)", ("1" if req.allow_discord else "0",))
            monitor.update_rules(allow_discord=req.allow_discord)
        if req.allow_ai_chats is not None:
            conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('allow_ai_chats', ?)", ("1" if req.allow_ai_chats else "0",))
            monitor.update_rules(allow_ai_chats=req.allow_ai_chats)
        if req.custom_whitelist is not None:
            conn.execute(
                "INSERT OR REPLACE INTO settings (key, value) VALUES ('custom_whitelist', ?)",
                (json.dumps(req.custom_whitelist, ensure_ascii=False),),
            )
            monitor.update_rules(custom_whitelist=req.custom_whitelist)
        if req.default_model in ("deepseek-chat", "deepseek-reasoner"):
            conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('default_model', ?)", (req.default_model,))
        if req.budget_usd is not None:
            conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('budget_usd', ?)", (f"{req.budget_usd:.2f}",))
        if req.extra_distractions is not None:
            conn.execute(
                "INSERT OR REPLACE INTO settings (key, value) VALUES ('extra_distractions', ?)",
                (json.dumps(req.extra_distractions, ensure_ascii=False),),
            )
            monitor.update_rules(extra_distractions=req.extra_distractions)

    return {
        "ok": True,
        "configured": bool(load_deepseek_api_key()),
        "balance": balance_res,
        "usage": get_usage_summary(),
    }


@app.post("/api/window/fullscreen")
def api_toggle_fullscreen(enabled: bool = True):
    _plein_ecran(bool(enabled))
    return {"ok": True, "fullscreen": enabled}


# ---------------------------------------------------------------------------
# Serve Static Frontend
# ---------------------------------------------------------------------------

app.mount("/", StaticFiles(directory=str(APP_ROOT / "web"), html=True), name="web")
