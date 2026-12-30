"""Répétition espacée calée sur la date d'examen, et progression."""
from __future__ import annotations

import math
import time
from datetime import date, datetime

from .database import db

HUNTER_RANKS = [
    (55, "8", "Brasier", "#ffd9a0"),
    (40, "7", "Grand feu", "#ffc27a"),
    (30, "6", "Foyer", "#ffab5c"),
    (22, "5", "Feu vif", "#f79248"),
    (15, "4", "Flamme", "#ea7c3c"),
    (9, "3", "Flammèche", "#d96a36"),
    (4, "2", "Braise", "#c25a33"),
    (1, "1", "Étincelle", "#a34d31"),
]


def xp_for_level(level: int) -> int:
    """Cumulative XP required to reach `level`."""
    if level <= 1:
        return 0
    return int(round(120 * ((level - 1) ** 1.38)))


def level_and_rank_for_xp(xp: int) -> tuple[int, str, str, str, int, int]:
    lvl = 1
    while xp >= xp_for_level(lvl + 1) and lvl < 99:
        lvl += 1
    cur_floor = xp_for_level(lvl)
    next_ceil = xp_for_level(lvl + 1)
    rank_code, rank_title, rank_color = "1", "Étincelle", "#a34d31"
    for min_l, code, title, color in HUNTER_RANKS:
        if lvl >= min_l:
            rank_code, rank_title, rank_color = code, title, color
            break
    return lvl, rank_code, rank_title, rank_color, cur_floor, next_ceil


def award_xp(
    amount: int,
    reason: str,
    module_code: str | None = None,
    stat_deltas: dict[str, int] | None = None,
) -> dict:
    """Awards XP, updates Solo Leveling stats/level/rank, and returns delta info."""
    now_iso = datetime.now().isoformat(timespec="seconds")
    today = datetime.now().strftime("%Y-%m-%d")
    with db() as conn:
        row = dict(conn.execute("SELECT * FROM rpg_state WHERE id = 1").fetchone())
        old_lvl = row["level"]
        old_rank = row["rank"]

        # Update streak
        streak = row["streak_days"]
        last_d = row["last_active_date"]
        if last_d and last_d != today:
            try:
                delta_days = (date.fromisoformat(today) - date.fromisoformat(last_d)).days
                if delta_days == 1:
                    streak += 1
                elif delta_days > 1:
                    streak = 1
            except Exception:
                pass

        # Streak multiplier (up to +35%)
        mult = 1.0 + min(0.35, max(0, streak - 1) * 0.05)
        final_xp = max(1, int(round(amount * mult))) if amount > 0 else amount
        new_xp = max(0, row["xp"] + final_xp)
        new_lvl, new_rank, rank_title, rank_color, cur_floor, next_ceil = level_and_rank_for_xp(new_xp)

        sd = stat_deltas or {}
        conn.execute(
            """
            UPDATE rpg_state SET
                xp = ?, level = ?, rank = ?,
                stat_int = stat_int + ?,
                stat_mem = stat_mem + ?,
                stat_pra = stat_pra + ?,
                stat_dis = stat_dis + ?,
                stat_end = stat_end + ?,
                streak_days = ?,
                last_active_date = ?
            WHERE id = 1
            """,
            (
                new_xp,
                new_lvl,
                new_rank,
                int(sd.get("int", 0)),
                int(sd.get("mem", 0)),
                int(sd.get("pra", 0)),
                int(sd.get("dis", 0)),
                int(sd.get("end", 0)),
                streak,
                today,
            ),
        )
        conn.execute(
            "INSERT INTO xp_log (amount, reason, module_code, created_at) VALUES (?, ?, ?, ?)",
            (final_xp, reason, module_code, now_iso),
        )
    return {
        "xp_awarded": final_xp,
        "total_xp": new_xp,
        "leveled_up": new_lvl > old_lvl,
        "ranked_up": new_rank != old_rank,
        "level": new_lvl,
        "rank": new_rank,
        "rank_title": rank_title,
        "rank_color": rank_color,
        "level_progress_pct": round(100 * (new_xp - cur_floor) / max(1, next_ceil - cur_floor), 1),
    }


def get_rpg_profile() -> dict:
    with db() as conn:
        row = dict(conn.execute("SELECT * FROM rpg_state WHERE id = 1").fetchone())
        recent_xp = [
            dict(r)
            for r in conn.execute(
                "SELECT amount, reason, module_code, created_at FROM xp_log ORDER BY id DESC LIMIT 12"
            ).fetchall()
        ]
        today = datetime.now().strftime("%Y-%m-%d")
        today_sessions = conn.execute(
            "SELECT COUNT(*) AS n, COALESCE(SUM(focused_sec), 0) AS sec, COALESCE(AVG(focus_score), 100) AS avg_f FROM focus_sessions WHERE substr(started_at, 1, 10) = ? AND validated = 1",
            (today,),
        ).fetchone()
        today_srs = conn.execute(
            "SELECT COUNT(*) AS n FROM srs_cards WHERE last_review_at >= ?",
            (time.mktime(datetime.now().replace(hour=0, minute=0, second=0, microsecond=0).timetuple()),),
        ).fetchone()

    lvl, rank, rank_title, rank_color, cur_floor, next_ceil = level_and_rank_for_xp(row["xp"])
    daily_quests = [
        {
            "id": "dq_focus",
            "title": "Finir 2 sessions vérifiées",
            "current": int(today_sessions["n"] or 0),
            "target": 2,
            "xp": 150,
            "done": int(today_sessions["n"] or 0) >= 2,
        },
        {
            "id": "dq_deep_time",
            "title": "Travailler 100 minutes concentré",
            "current": int(round((today_sessions["sec"] or 0) / 60)),
            "target": 100,
            "xp": 180,
            "done": (today_sessions["sec"] or 0) >= 6000,
        },
        {
            "id": "dq_srs",
            "title": "Revoir 15 cartes",
            "current": int(today_srs["n"] or 0),
            "target": 15,
            "xp": 120,
            "done": int(today_srs["n"] or 0) >= 15,
        },
    ]

    return {
        **row,
        "level": lvl,
        "rank": rank,
        "rank_title": rank_title,
        "rank_color": rank_color,
        "xp_current_level": row["xp"] - cur_floor,
        "xp_next_level_need": max(1, next_ceil - cur_floor),
        "level_progress_pct": round(100 * (row["xp"] - cur_floor) / max(1, next_ceil - cur_floor), 1),
        "today_validated_sessions": int(today_sessions["n"] or 0),
        "today_focused_min": int(round((today_sessions["sec"] or 0) / 60)),
        "today_avg_focus": round(float(today_sessions["avg_f"] or 100.0), 1),
        "daily_quests": daily_quests,
        "recent_xp": recent_xp,
    }


def review_srs_card(card_id: int, rating: int) -> dict:
    """Exam-Horizon FSRS-inspired scheduler.

    rating: 1=Again, 2=Hard, 3=Good, 4=Easy.
    Compresses intervals dynamically so every due card gets reviewed BEFORE its exam date!
    """
    now = time.time()
    with db() as conn:
        card = conn.execute("SELECT * FROM srs_cards WHERE id = ?", (card_id,)).fetchone()
        if not card:
            raise ValueError("Carte introuvable")
        mod = conn.execute("SELECT exam_date FROM modules WHERE code = ?", (card["module_code"],)).fetchone()
        exam_date_str = mod["exam_date"] if mod else None

        s = float(card["stability"])
        d = float(card["difficulty"])
        reps = int(card["reps"])
        lapses = int(card["lapses"])

        if rating == 1:  # Again — immediate short relearning
            lapses += 1
            reps = 0
            s = max(0.15, s * 0.4)
            d = min(10.0, d + 0.8)
            interval_hours = 0.25  # 15 minutes
        elif rating == 2:  # Hard
            reps += 1
            s = max(0.5, s * 1.25)
            d = min(10.0, d + 0.25)
            interval_hours = max(4.0, s * 14.0)
        elif rating == 3:  # Good
            reps += 1
            s = max(0.9, s * (2.1 - d * 0.06))
            d = max(1.5, d - 0.1)
            interval_hours = max(10.0, s * 24.0)
        else:  # Easy (4)
            reps += 1
            s = max(1.6, s * (2.8 - d * 0.05))
            d = max(1.0, d - 0.35)
            interval_hours = max(24.0, s * 36.0)

        # Exam-Horizon Compression: never schedule past (exam_day - 12h)!
        if exam_date_str:
            try:
                exam_dt = datetime.fromisoformat(f"{exam_date_str}T09:00:00")
                hours_left = max(1.0, (exam_dt.timestamp() - now) / 3600.0)
                if rating > 1:
                    max_allowed_hours = max(2.0, hours_left * 0.55)
                    interval_hours = min(interval_hours, max_allowed_hours)
            except Exception:
                pass

        due_at = now + interval_hours * 3600.0
        conn.execute(
            """
            UPDATE srs_cards
            SET stability = ?, difficulty = ?, reps = ?, lapses = ?, due_at = ?, last_review_at = ?
            WHERE id = ?
            """,
            (round(s, 3), round(d, 2), reps, lapses, due_at, now, card_id),
        )

        # Boost concept mastery slightly on successful recall
        if card["concept_id"] and rating >= 3:
            boost = 6.0 if rating == 3 else 10.0
            conn.execute(
                """
                UPDATE concepts
                SET mastery = MIN(100.0, mastery + ?), verified_count = verified_count + 1, last_verified_at = ?
                WHERE id = ?
                """,
                (boost, datetime.now().isoformat(timespec="seconds"), card["concept_id"]),
            )

    xp = award_xp(
        10 if rating >= 3 else 4,
        f"Carte revue, {card['module_code']}",
        card["module_code"],
        {"mem": 1 if rating >= 3 else 0},
    )
    return {
        "card_id": card_id,
        "next_interval_hours": round(interval_hours, 2),
        "stability": round(s, 2),
        "difficulty": round(d, 2),
        "xp": xp,
    }
