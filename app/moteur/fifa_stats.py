"""FIFA-Style Performance & Hexagon Radar Engine for Braise v2.

Computes:
1. Global FIFA Player Card:
   - OVR (0..99), FIFA Card Tier (Bronze / Argent / Or / Or Rare / Icône / Brasier)
   - 6 Global Hexagon Axes: THE, PRA, EXA, MEM, FOC, CAL
   - Weighted projected exam average (/20), total hours, calibration insight, recent trend
2. Per-Module FIFA Card (for all 8 exam modules):
   - OVR (0..99), projected exam grade (/20)
   - 6 Module-specific Hexagon Axes (from pack `fifa_axes` or official defaults)
   - Weakest axis spotlight so the student always knows what to drill next
"""
from __future__ import annotations

import json
import time
from typing import Any

from . import ajouts
from .database import db
from .scenarios import DEFAULT_FIFA_AXES, load_module_pack


def _clamp99(v: float) -> int:
    return int(round(max(0.0, min(99.0, v))))


def _fifa_tier(ovr: int) -> dict[str, str]:
    if ovr >= 90:
        return {"code": "TOTY", "label": "Brasier — Monarque", "accent": "#ffd97d", "badge": "S+"}
    if ovr >= 82:
        return {"code": "ICON", "label": "Icône — Grand Feu", "accent": "#ffb86c", "badge": "S"}
    if ovr >= 74:
        return {"code": "GOLD_RARE", "label": "Or Rare — Feu Vif", "accent": "#ffa45c", "badge": "A"}
    if ovr >= 64:
        return {"code": "GOLD", "label": "Or — Flamme", "accent": "#f0b45a", "badge": "B"}
    if ovr >= 50:
        return {"code": "SILVER", "label": "Argent — Braise", "accent": "#c8d0dc", "badge": "C"}
    return {"code": "BRONZE", "label": "Bronze — Étincelle", "accent": "#cd8e63", "badge": "D"}


def _planned_hours_by_module() -> dict[str, float]:
    out: dict[str, float] = {}
    for day in ajouts.PLAN:
        for slot in day.get("s") or []:
            mins = slot.get("min") or 0
            if not mins:
                continue
            if slot.get("m2"):
                out[slot["m"]] = out.get(slot["m"], 0.0) + mins / 120.0
                out[slot["m2"]] = out.get(slot["m2"], 0.0) + mins / 120.0
            elif slot.get("m"):
                out[slot["m"]] = out.get(slot["m"], 0.0) + mins / 60.0
    return out


def compute_module_fifa(conn, code: str, planned_h: float, slot_time_map: dict[str, int]) -> dict[str, Any]:
    pack = load_module_pack(code)
    axes_def = pack["fifa_axes"]
    mod_row = conn.execute("SELECT * FROM modules WHERE code = ?", (code,)).fetchone()
    coef = int(mod_row["coef"]) if mod_row else 2
    self_conf = int(mod_row["self_confidence"] or 0) if mod_row else 0

    # Concepts mastery
    c_rows = conn.execute(
        "SELECT id, title, mastery, verified_count FROM concepts WHERE module_code = ? ORDER BY rowid",
        (code,),
    ).fetchall()
    avg_concept = sum(float(r["mastery"] or 0.0) for r in c_rows) / max(1, len(c_rows))

    # Scenario progress per axis
    sp_rows = conn.execute(
        "SELECT scenario_id, exercise_num, status, self_score, axes_json FROM scenario_progress WHERE module_code = ?",
        (code,),
    ).fetchall()
    axis_scores_list: dict[str, list[float]] = {a["id"]: [] for a in axes_def}
    for sp in sp_rows:
        sc_val = float(sp["self_score"] if sp["self_score"] is not None else (90.0 if sp["status"] == "mastered" else 50.0))
        try:
            ax_list = json.loads(sp["axes_json"] or "[]")
        except Exception:
            ax_list = []
        for ax in ax_list:
            if ax in axis_scores_list:
                axis_scores_list[ax].append(sc_val)

    # Roadmap completion
    rm_steps = pack["study_roadmap"]
    rm_done_ids = {
        r["step_id"]
        for r in conn.execute("SELECT step_id FROM roadmap_progress WHERE module_code = ? AND done = 1", (code,)).fetchall()
    }
    rm_pct = (100.0 * sum(1 for s in rm_steps if s["step_id"] in rm_done_ids) / len(rm_steps)) if rm_steps else 0.0

    # SRS cards per axis / overall
    srs_rows = conn.execute(
        "SELECT concept_id, reps, lapses, stability FROM srs_cards WHERE module_code = ?",
        (code,),
    ).fetchall()
    srs_reviewed = [r for r in srs_rows if (r["reps"] or 0) > 0 or (r["lapses"] or 0) > 0]
    srs_axis_scores: dict[str, list[float]] = {a["id"]: [] for a in axes_def}
    for r in srs_reviewed:
        rep_s = min(100.0, 35.0 + float(r["stability"] or 0.4) * 28.0 - float(r["lapses"] or 0) * 10.0)
        cid = r["concept_id"]
        if cid in srs_axis_scores:
            srs_axis_scores[cid].append(max(10.0, rep_s))
    mod_srs_score = (
        sum(max(10.0, min(100.0, 35.0 + float(r["stability"] or 0.4) * 28.0 - float(r["lapses"] or 0) * 10.0)) for r in srs_reviewed)
        / len(srs_reviewed)
        if srs_reviewed
        else 0.0
    )

    # Exams best score (/20 -> 0..100)
    ex_row = conn.execute(
        "SELECT MAX(best_score) AS best, COUNT(*) AS n, SUM(attempts) AS att FROM exams WHERE module_code = ?",
        (code,),
    ).fetchone()
    best_exam_20 = float(ex_row["best"]) if ex_row and ex_row["best"] is not None else None
    exam_pct = best_exam_20 * 5.0 if best_exam_20 is not None else 0.0

    # Videos watched
    v_row = conn.execute(
        "SELECT COUNT(*) AS total, SUM(CASE WHEN watched=1 THEN 1 ELSE 0 END) AS done FROM videos WHERE module_code = ?",
        (code,),
    ).fetchone()
    vid_pct = (100.0 * (v_row["done"] or 0) / v_row["total"]) if (v_row and v_row["total"]) else 0.0

    # Focus sessions & total study seconds
    fs_row = conn.execute(
        """
        SELECT COUNT(*) AS n,
               COALESCE(SUM(actual_sec), 0) AS sec,
               COALESCE(SUM(CASE WHEN slot_id IS NULL THEN actual_sec ELSE 0 END), 0) AS free_sec,
               COALESCE(AVG(focus_score), 0) AS avg_f,
               COALESCE(AVG(ai_score), 0) AS avg_ai
        FROM focus_sessions
        WHERE module_code = ? AND actual_sec > 30
        """,
        (code,),
    ).fetchone()
    # Add slot_time seconds for this module
    slot_sec = 0
    for day in ajouts.PLAN:
        for idx, slot in enumerate(day.get("s") or []):
            s_val = slot_time_map.get(f"{day['d']}/{idx}", 0)
            if not s_val:
                continue
            if slot.get("m2"):
                if slot.get("m") == code or slot.get("m2") == code:
                    slot_sec += s_val // 2
            elif slot.get("m") == code:
                slot_sec += s_val
    total_sec = slot_sec + int(fs_row["free_sec"] or 0)
    time_pct = min(100.0, (total_sec / max(1.0, planned_h * 3600.0)) * 100.0) if planned_h > 0 else 0.0

    # Objectives done for this module
    mod_obj_ids = []
    for day in ajouts.PLAN:
        for idx, slot in enumerate(day.get("s") or []):
            for k, _ in enumerate(slot.get("o") or []):
                m_target = slot.get("m2") if (slot.get("m2") and k > 0) else slot.get("m")
                if m_target == code:
                    mod_obj_ids.append(f"{day['d']}/{idx}/{k}")
    done_objs = 0
    if mod_obj_ids:
        placeholders = ",".join("?" * len(mod_obj_ids))
        done_objs = conn.execute(
            f"SELECT COUNT(*) FROM objective_progress WHERE done = 1 AND obj_id IN ({placeholders})",
            mod_obj_ids,
        ).fetchone()[0]
    obj_pct = (100.0 * done_objs / len(mod_obj_ids)) if mod_obj_ids else 0.0

    # Baseline engagement floor so starting progress is visibly reflected on radar
    base_floor = avg_concept * 0.40 + obj_pct * 0.20 + rm_pct * 0.15 + time_pct * 0.15 + vid_pct * 0.10

    # Map existing concepts across the 6 axes evenly as secondary signal
    concept_by_axis: dict[str, list[float]] = {a["id"]: [] for a in axes_def}
    for i, c in enumerate(c_rows):
        ax_id = axes_def[i % len(axes_def)]["id"]
        concept_by_axis[ax_id].append(float(c["mastery"] or 0.0))

    # Count total available scenario exercises per axis (so 1 solved out of 4 doesn't instantly give 99)
    avail_ex_per_axis: dict[str, int] = {a["id"]: 0 for a in axes_def}
    for sc in pack["scenarios"]:
        for ex in sc["exercises"]:
            for ax in ex.get("axes") or []:
                if ax in avail_ex_per_axis:
                    avail_ex_per_axis[ax] += 1

    axes_out = []
    weighted_sum = 0.0
    weight_total = 0.0
    for ax in axes_def:
        aid = ax["id"]
        w = float(ax.get("weight") or 1.0)
        sc_vals = axis_scores_list.get(aid) or []
        c_vals = concept_by_axis.get(aid) or []
        srs_vals = srs_axis_scores.get(aid) or []

        # Combine scenario practice (primary!), concept mastery, SRS, exam, and baseline
        if sc_vals:
            avail = max(len(sc_vals), avail_ex_per_axis.get(aid, 0), 1)
            coverage = min(1.0, len(sc_vals) / max(1, min(avail, 3)))
            sc_avg = (sum(sc_vals) / len(sc_vals)) * (0.45 + 0.55 * coverage)
        else:
            sc_avg = None

        c_avg = (sum(c_vals) / len(c_vals)) if c_vals else avg_concept
        srs_avg = (sum(srs_vals) / len(srs_vals)) if srs_vals else mod_srs_score

        if sc_avg is not None:
            raw_val = sc_avg * 0.52 + c_avg * 0.22 + max(exam_pct, srs_avg) * 0.14 + base_floor * 0.12
        else:
            raw_val = c_avg * 0.42 + exam_pct * 0.22 + srs_avg * 0.16 + base_floor * 0.20

        val = _clamp99(raw_val)
        axes_out.append({
            "id": aid,
            "short": ax["short"],
            "label": ax["label"],
            "value": val,
            "solved_count": len(sc_vals),
            "available_count": avail_ex_per_axis.get(aid, 0),
        })
        weighted_sum += val * w
        weight_total += w

    ovr = _clamp99(weighted_sum / max(0.01, weight_total))
    projected_20 = round(min(20.0, ovr * 0.20), 1)
    weakest = min(axes_out, key=lambda x: x["value"]) if axes_out else None

    return {
        "module_code": code,
        "coef": coef,
        "ovr": ovr,
        "tier": _fifa_tier(ovr),
        "projected_20": projected_20,
        "self_confidence": self_conf,
        "pack_loaded": pack["pack_loaded"],
        "axes": axes_out,
        "weakest_axis": weakest,
        "hours_done": round(total_sec / 3600.0, 2),
        "hours_planned": round(planned_h, 1),
        "scenarios_solved": len(sp_rows),
        "best_exam_20": best_exam_20,
        "obj_pct": round(obj_pct, 1),
        "avg_focus": round(float(fs_row["avg_f"] or 0.0), 1) if (fs_row and fs_row["n"]) else None,
    }


def compute_fifa_dashboard() -> dict[str, Any]:
    """Computes Global FIFA Card + all 8 Module FIFA Cards + Trend Series."""
    planned_map = _planned_hours_by_module()
    with db() as conn:
        slot_time_map = {
            r["slot_id"]: int(r["seconds"])
            for r in conn.execute("SELECT slot_id, seconds FROM slot_time").fetchall()
        }
        modules_fifa: dict[str, dict[str, Any]] = {}
        for code in DEFAULT_FIFA_AXES:
            modules_fifa[code] = compute_module_fifa(conn, code, planned_map.get(code, 6.0), slot_time_map)

        # Global THE (Théorie): weighted concept mastery + objectives + roadmap + videos
        c_avg = float(conn.execute("SELECT COALESCE(AVG(mastery), 0) FROM concepts").fetchone()[0] or 0.0)
        tot_objs = sum(len(s.get("o") or []) for d in ajouts.PLAN for s in d.get("s") or [])
        done_objs = int(conn.execute("SELECT COUNT(*) FROM objective_progress WHERE done = 1").fetchone()[0] or 0)
        obj_global = (100.0 * done_objs / max(1, tot_objs))
        vid_row = conn.execute("SELECT COUNT(*) AS t, SUM(CASE WHEN watched=1 THEN 1 ELSE 0 END) AS d FROM videos").fetchone()
        vid_global = (100.0 * (vid_row["d"] or 0) / max(1, vid_row["t"] or 1))
        stat_the = _clamp99(c_avg * 0.55 + obj_global * 0.30 + vid_global * 0.15)

        # Global PRA (Pratique): scenario exercises solved + weighted score + RPG PRA activity
        sp_rows = conn.execute("SELECT self_score, status FROM scenario_progress").fetchall()
        if sp_rows:
            sp_avg = sum(float(r["self_score"] if r["self_score"] is not None else 70.0) for r in sp_rows) / len(sp_rows)
            sp_cov = min(1.0, len(sp_rows) / 24.0)
            stat_pra = _clamp99(sp_avg * (0.40 + 0.60 * sp_cov))
        else:
            rpg_pra = int(conn.execute("SELECT stat_pra FROM rpg_state WHERE id = 1").fetchone()[0] or 10)
            stat_pra = _clamp99(max(0.0, (rpg_pra - 10) * 3.0))

        # Global EXA (Examens): average of module exam best scores + scenario annales
        ex_rows = conn.execute("SELECT best_score FROM exams WHERE best_score IS NOT NULL").fetchall()
        if ex_rows:
            ex_avg = (sum(float(r["best_score"]) for r in ex_rows) / len(ex_rows)) * 5.0
            ex_cov = min(1.0, len(ex_rows) / 8.0)
            stat_exa = _clamp99(ex_avg * (0.45 + 0.55 * ex_cov))
        else:
            stat_exa = _clamp99(stat_pra * 0.35)

        # Global MEM (Mémoire FSRS): card retention & review coverage
        srs_all = conn.execute("SELECT reps, lapses, stability FROM srs_cards").fetchall()
        srs_rev = [r for r in srs_all if (r["reps"] or 0) > 0 or (r["lapses"] or 0) > 0]
        if srs_rev:
            ret_avg = sum(
                max(15.0, min(100.0, 40.0 + float(r["stability"] or 0.4) * 26.0 - float(r["lapses"] or 0) * 10.0))
                for r in srs_rev
            ) / len(srs_rev)
            cov_mem = min(1.0, len(srs_rev) / max(20.0, len(srs_all) * 0.5))
            stat_mem = _clamp99(ret_avg * (0.40 + 0.60 * cov_mem))
        else:
            stat_mem = 0

        # Global FOC (Focus / Discipline): average focus score & total studied hours
        sess_rows = conn.execute(
            "SELECT actual_sec, focus_score, ai_score, started_at, module_code FROM focus_sessions WHERE ended_at IS NOT NULL AND actual_sec > 30 ORDER BY id DESC LIMIT 20"
        ).fetchall()
        tot_sec = sum(slot_time_map.values()) + int(
            conn.execute("SELECT COALESCE(SUM(actual_sec), 0) FROM focus_sessions WHERE slot_id IS NULL").fetchone()[0] or 0
        )
        if sess_rows:
            avg_foc = sum(float(r["focus_score"] or 80.0) for r in sess_rows) / len(sess_rows)
            vol_foc = min(100.0, (tot_sec / 3600.0) / 30.0 * 100.0)
            stat_foc = _clamp99(avg_foc * 0.65 + vol_foc * 0.35)
        else:
            stat_foc = _clamp99(min(60.0, (tot_sec / 3600.0) * 10.0))

        # Global CAL (Calibration métacognitive): 100 - average |predicted - actual|
        cal_rows = conn.execute("SELECT predicted_conf, actual_score FROM calibration_log ORDER BY id DESC LIMIT 20").fetchall()
        if cal_rows:
            avg_err = sum(abs(r["predicted_conf"] * 20.0 - float(r["actual_score"])) for r in cal_rows) / len(cal_rows)
            avg_gap = sum((r["predicted_conf"] * 20.0 - float(r["actual_score"])) for r in cal_rows) / len(cal_rows)
            stat_cal = _clamp99(max(15.0, 100.0 - avg_err * 1.4))
        else:
            avg_gap = 0.0
            stat_cal = _clamp99(min(55.0, (stat_the + stat_foc) * 0.35))

        global_axes = [
            {"id": "THE", "short": "THE", "label": "Théorie & Cours", "value": stat_the},
            {"id": "PRA", "short": "PRA", "label": "Pratique & Scénarios", "value": stat_pra},
            {"id": "EXA", "short": "EXA", "label": "Examens Blancs", "value": stat_exa},
            {"id": "MEM", "short": "MEM", "label": "Mémoire FSRS", "value": stat_mem},
            {"id": "FOC", "short": "FOC", "label": "Focus & Discipline", "value": stat_foc},
            {"id": "CAL", "short": "CAL", "label": "Calibration Réel", "value": stat_cal},
        ]

        global_ovr = _clamp99(
            stat_the * 0.20
            + stat_pra * 0.24
            + stat_exa * 0.20
            + stat_mem * 0.14
            + stat_foc * 0.12
            + stat_cal * 0.10
        )

        # Coef-weighted projected semester average (/20)
        w_sum = sum(m["projected_20"] * m["coef"] for m in modules_fifa.values())
        c_sum = sum(m["coef"] for m in modules_fifa.values())
        projected_semester_20 = round(w_sum / max(1, c_sum), 2)

        trend = [
            {
                "date": (r["started_at"] or "")[:10],
                "module": r["module_code"],
                "focus": round(float(r["focus_score"] or 0.0), 1),
                "ai": round(float(r["ai_score"]), 1) if r["ai_score"] is not None else None,
                "min": round(int(r["actual_sec"] or 0) / 60.0, 1),
            }
            for r in reversed(sess_rows[:12])
        ]

    return {
        "global": {
            "ovr": global_ovr,
            "tier": _fifa_tier(global_ovr),
            "axes": global_axes,
            "projected_semester_20": projected_semester_20,
            "calibration_gap": round(avg_gap, 1),
            "total_hours": round(tot_sec / 3600.0, 1),
            "scenarios_solved_total": sum(m["scenarios_solved"] for m in modules_fifa.values()),
            "packs_loaded_count": sum(1 for m in modules_fifa.values() if m["pack_loaded"]),
        },
        "modules": modules_fifa,
        "trend": trend,
    }
