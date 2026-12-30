"""Base SQLite (WAL et FTS5) de Braise."""
from __future__ import annotations

import json
import sqlite3
import time
from contextlib import contextmanager
from datetime import datetime
from typing import Iterator

from .config import DB_PATH
from .curriculum import BOSS_EXAMS, CONCEPTS, MODULES, SCHEDULE_PLAN, STARTER_FLASHCARDS


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


@contextmanager
def db() -> Iterator[sqlite3.Connection]:
    conn = _connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS modules (
                code TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                short TEXT NOT NULL,
                coef INTEGER NOT NULL,
                credits INTEGER NOT NULL,
                exam_date TEXT,
                exam_time TEXT,
                target_hours REAL NOT NULL,
                accent TEXT NOT NULL,
                dungeon_rank TEXT NOT NULL,
                boss_name TEXT NOT NULL,
                exam_format TEXT NOT NULL,
                battle_plan_json TEXT NOT NULL,
                traps_json TEXT NOT NULL,
                self_confidence INTEGER DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS concepts (
                id TEXT PRIMARY KEY,
                module_code TEXT NOT NULL,
                title TEXT NOT NULL,
                priority TEXT NOT NULL,
                summary TEXT NOT NULL,
                mastery REAL DEFAULT 0.0,
                verified_count INTEGER DEFAULT 0,
                last_verified_at TEXT,
                notes TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS documents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                module_code TEXT NOT NULL,
                title TEXT NOT NULL,
                category TEXT NOT NULL, -- cours | td | tp | exam | fiche | scan
                source TEXT NOT NULL,   -- drive | local
                file_path TEXT UNIQUE NOT NULL,
                ext TEXT NOT NULL,
                pages INTEGER DEFAULT 0,
                size_bytes INTEGER DEFAULT 0,
                text_chars INTEGER DEFAULT 0,
                indexed_at TEXT NOT NULL
            );

            CREATE VIRTUAL TABLE IF NOT EXISTS doc_chunks USING fts5(
                doc_id UNINDEXED,
                module_code,
                doc_title,
                page_num UNINDEXED,
                content,
                tokenize='unicode61 remove_diacritics 2'
            );

            CREATE TABLE IF NOT EXISTS videos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                module_code TEXT NOT NULL,
                concept_label TEXT NOT NULL,
                video_id TEXT NOT NULL,
                title TEXT NOT NULL,
                channel TEXT NOT NULL,
                duration INTEGER DEFAULT 0,
                url TEXT NOT NULL,
                watched INTEGER DEFAULT 0,
                UNIQUE(module_code, video_id)
            );

            CREATE TABLE IF NOT EXISTS exams (
                id TEXT PRIMARY KEY,
                module_code TEXT NOT NULL,
                title TEXT NOT NULL,
                source TEXT NOT NULL,
                duration_min INTEGER NOT NULL,
                difficulty TEXT NOT NULL,
                questions_json TEXT NOT NULL,
                best_score REAL,
                attempts INTEGER DEFAULT 0,
                last_feedback_json TEXT
            );

            CREATE TABLE IF NOT EXISTS objective_progress (
                obj_id TEXT PRIMARY KEY,
                done INTEGER DEFAULT 0,
                verified_by_ai INTEGER DEFAULT 0,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS day_notes (
                day_iso TEXT PRIMARY KEY,
                note TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS slot_time (
                slot_id TEXT PRIMARY KEY,
                seconds INTEGER DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS focus_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slot_id TEXT,
                module_code TEXT NOT NULL,
                title TEXT NOT NULL,
                strictness TEXT NOT NULL,
                started_at TEXT NOT NULL,
                ended_at TEXT,
                planned_sec INTEGER NOT NULL,
                actual_sec INTEGER DEFAULT 0,
                focused_sec INTEGER DEFAULT 0,
                distracted_sec INTEGER DEFAULT 0,
                focus_score REAL DEFAULT 100.0,
                distraction_strikes INTEGER DEFAULT 0,
                ai_score REAL,
                ai_grade TEXT,
                confidence_before INTEGER,
                validated INTEGER DEFAULT 0,
                xp_earned INTEGER DEFAULT 0,
                top_apps_json TEXT DEFAULT '[]',
                distraction_log_json TEXT DEFAULT '[]',
                verification_json TEXT DEFAULT '{}'
            );

            CREATE TABLE IF NOT EXISTS srs_cards (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                module_code TEXT NOT NULL,
                concept_id TEXT,
                front TEXT NOT NULL,
                back TEXT NOT NULL,
                source TEXT DEFAULT 'core',
                stability REAL DEFAULT 0.4,
                difficulty REAL DEFAULT 5.0,
                reps INTEGER DEFAULT 0,
                lapses INTEGER DEFAULT 0,
                due_at REAL NOT NULL,
                last_review_at REAL,
                UNIQUE(module_code, front)
            );

            CREATE TABLE IF NOT EXISTS tutor_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                module_code TEXT NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                sources_json TEXT DEFAULT '[]',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS calibration_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                module_code TEXT NOT NULL,
                predicted_conf INTEGER NOT NULL, -- 1..5
                actual_score REAL NOT NULL,      -- 0..100
                context TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS rpg_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                hunter_name TEXT DEFAULT 'Première année',
                xp INTEGER DEFAULT 0,
                level INTEGER DEFAULT 1,
                rank TEXT DEFAULT 'E',
                stat_int INTEGER DEFAULT 10,
                stat_mem INTEGER DEFAULT 10,
                stat_pra INTEGER DEFAULT 10,
                stat_dis INTEGER DEFAULT 10,
                stat_end INTEGER DEFAULT 10,
                streak_days INTEGER DEFAULT 1,
                last_active_date TEXT,
                penalty_debt INTEGER DEFAULT 0,
                total_sessions INTEGER DEFAULT 0,
                bosses_cleared INTEGER DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS xp_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                amount INTEGER NOT NULL,
                reason TEXT NOT NULL,
                module_code TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS api_usage (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                model TEXT NOT NULL,
                endpoint TEXT NOT NULL,
                prompt_tokens INTEGER DEFAULT 0,
                cache_hit_tokens INTEGER DEFAULT 0,
                completion_tokens INTEGER DEFAULT 0,
                cost_usd REAL DEFAULT 0.0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audio_tracks (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                file_name TEXT NOT NULL,
                duration INTEGER DEFAULT 0,
                source_url TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS scenario_progress (
                scenario_id TEXT NOT NULL,
                exercise_num INTEGER NOT NULL,
                module_code TEXT NOT NULL,
                status TEXT DEFAULT 'in_progress',
                self_score REAL,
                revealed_level INTEGER DEFAULT 0,
                user_answer TEXT DEFAULT '',
                axes_json TEXT DEFAULT '[]',
                updated_at TEXT NOT NULL,
                PRIMARY KEY (scenario_id, exercise_num)
            );

            CREATE TABLE IF NOT EXISTS roadmap_progress (
                step_id TEXT PRIMARY KEY,
                module_code TEXT NOT NULL,
                done INTEGER DEFAULT 0,
                updated_at TEXT NOT NULL
            );
            """
        )

        # Seed RPG singleton
        conn.execute(
            """
            INSERT OR IGNORE INTO rpg_state (id, last_active_date)
            VALUES (1, ?)
            """,
            (datetime.now().strftime("%Y-%m-%d"),),
        )

        # Seed default settings (Focus v2 defaults: Braise Floating Pill + Coop mode)
        defaults = {
            "strictness": "coop",
            "focus_display_mode": "pill",
            "allow_discord": "1",
            "allow_ai_chats": "1",
            "custom_whitelist": "[]",
            "theme": "system",
            "default_model": "deepseek-chat",
            "extra_distractions": "[]",
            "budget_usd": "2.00",
        }
        for k, v in defaults.items():
            conn.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, v))

        # Seed Modules
        for code, m in MODULES.items():
            conn.execute(
                """
                INSERT INTO modules (
                    code, name, short, coef, credits, exam_date, exam_time,
                    target_hours, accent, dungeon_rank, boss_name, exam_format,
                    battle_plan_json, traps_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(code) DO UPDATE SET
                    name=excluded.name,
                    short=excluded.short,
                    coef=excluded.coef,
                    credits=excluded.credits,
                    exam_date=excluded.exam_date,
                    exam_time=excluded.exam_time,
                    target_hours=excluded.target_hours,
                    accent=excluded.accent,
                    dungeon_rank=excluded.dungeon_rank,
                    boss_name=excluded.boss_name,
                    exam_format=excluded.exam_format,
                    battle_plan_json=excluded.battle_plan_json,
                    traps_json=excluded.traps_json
                """,
                (
                    code,
                    m["name"],
                    m["short"],
                    m["coef"],
                    m["credits"],
                    m["exam_date"],
                    m["exam_time"],
                    m["target_hours"],
                    m["accent"],
                    m["dungeon_rank"],
                    m["boss_name"],
                    m["exam_format"],
                    json.dumps(m["battle_plan"], ensure_ascii=False),
                    json.dumps(m["high_yield_traps"], ensure_ascii=False),
                ),
            )

        # Seed Concepts
        for mod, cid, title, prio, summary in CONCEPTS:
            conn.execute(
                """
                INSERT OR IGNORE INTO concepts (id, module_code, title, priority, summary)
                VALUES (?, ?, ?, ?, ?)
                """,
                (cid, mod, title, prio, summary),
            )

        # Seed Boss Raid Exams
        for ex in BOSS_EXAMS:
            conn.execute(
                """
                INSERT OR IGNORE INTO exams (id, module_code, title, source, duration_min, difficulty, questions_json)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ex["id"],
                    ex["module"],
                    ex["title"],
                    ex["source"],
                    ex["duration_min"],
                    ex["difficulty"],
                    json.dumps(ex["questions"], ensure_ascii=False),
                ),
            )

        # Seed Starter FSRS Flashcards (due immediately)
        now_ts = time.time()
        for mod, cid, front, back in STARTER_FLASHCARDS:
            conn.execute(
                """
                INSERT OR IGNORE INTO srs_cards (module_code, concept_id, front, back, source, due_at)
                VALUES (?, ?, ?, ?, 'core', ?)
                """,
                (mod, cid, front, back, now_ts),
            )



def search_chunks(module_code: str | None, query: str, limit: int = 6) -> list[dict]:
    """FTS5 semantic-keyword retrieval over indexed course/TD/TP/exam chunks."""
    # Sanitize query tokens for FTS5 MATCH
    tokens = [t for t in "".join(ch if ch.isalnum() else " " for ch in query).split() if len(t) >= 2]
    with db() as conn:
        if tokens:
            fts_q = " OR ".join(f'"{t}"*' for t in tokens[:10])
            try:
                if module_code and module_code != "ALL":
                    rows = conn.execute(
                        """
                        SELECT doc_id, module_code, doc_title, page_num,
                               substr(content, 1, 900) AS excerpt, bm25(doc_chunks) AS rank
                        FROM doc_chunks
                        WHERE module_code = ? AND doc_chunks MATCH ?
                        ORDER BY rank
                        LIMIT ?
                        """,
                        (module_code, fts_q, limit),
                    ).fetchall()
                else:
                    rows = conn.execute(
                        """
                        SELECT doc_id, module_code, doc_title, page_num,
                               substr(content, 1, 900) AS excerpt, bm25(doc_chunks) AS rank
                        FROM doc_chunks
                        WHERE doc_chunks MATCH ?
                        ORDER BY rank
                        LIMIT ?
                        """,
                        (fts_q, limit),
                    ).fetchall()
                if rows:
                    return [dict(r) for r in rows]
            except Exception:
                pass

        # Fallback: first representative chunks of that module
        if module_code and module_code != "ALL":
            rows = conn.execute(
                """
                SELECT doc_id, module_code, doc_title, page_num,
                       substr(content, 1, 900) AS excerpt
                FROM doc_chunks
                WHERE module_code = ?
                LIMIT ?
                """,
                (module_code, limit),
            ).fetchall()
            return [dict(r) for r in rows]
        return []
