"""Lit les documents fournis avec l'app et ceux que l'étudiant ajoute dans vault/drive/CODE."""
from __future__ import annotations

import json
import pathlib
import re
from datetime import datetime


from .config import (
    AUDIO_DIR,
    CURATED_VIDEOS_PATH,
    DOCS_DIR,
    DRIVE_DIR,
    LOCAL_SINGLE_FILES,
    LOCAL_STUDY_SOURCES,
)
from .database import db

SUPPORTED_EXTS = {".pdf", ".pptx", ".ipynb", ".md", ".txt", ".html", ".htm", ".png", ".jpg", ".jpeg", ".webp"}
SKIP_DIR_NAMES = {
    ".venv", "venv", "node_modules", "__pycache__", ".git", ".obsidian",
    ".ipynb_checkpoints", "bg_cache", "pdb_cache", "verification_pdf",
    "verification_pdf_v1", "assets_notebook", "dataset", "datasets", "output",
}


def _categorize(path: pathlib.Path) -> str:
    low = (path.parent.name + " " + path.name).lower()
    if any(k in low for k in ("exam", "rattrapage", "controle", "contrôle", "test", "assessment", "sujet", "annale")):
        return "exam"
    if any(k in low for k in ("fiche", "resume", "résumé", "synthese", "synthèse", "memo", "mémo")):
        return "fiche"
    if any(k in low for k in ("td", "exercice")):
        return "td"
    if any(k in low for k in ("tp", ".ipynb", "rapport")):
        return "tp"
    if path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
        return "scan"
    return "cours"


def _infer_module_from_filename(default_mod: str, path: pathlib.Path) -> str:
    return default_mod


def _extract_pages(path: pathlib.Path) -> list[tuple[int, str]]:
    ext = path.suffix.lower()
    pages: list[tuple[int, str]] = []
    try:
        if ext == ".pdf":
            import pymupdf

            with pymupdf.open(str(path)) as doc:
                for idx, page in enumerate(doc):
                    txt = (page.get_text("text") or "").strip()
                    if txt:
                        pages.append((idx + 1, txt))
                return pages if pages else [(1, "")]
        if ext == ".pptx":
            from pptx import Presentation

            prs = Presentation(str(path))
            for idx, slide in enumerate(prs.slides):
                parts = []
                for shape in slide.shapes:
                    if hasattr(shape, "text") and shape.text:
                        parts.append(shape.text.strip())
                txt = "\n".join(p for p in parts if p)
                if txt:
                    pages.append((idx + 1, txt))
            return pages if pages else [(1, "")]
        if ext == ".ipynb":
            nb = json.loads(path.read_text(encoding="utf-8", errors="ignore"))
            cells = []
            for idx, cell in enumerate(nb.get("cells", [])):
                src = "".join(cell.get("source", []))
                if src.strip():
                    cells.append((idx + 1, f"[{cell.get('cell_type','cell')}]\n{src.strip()}"))
            return cells if cells else [(1, "")]
        if ext in {".md", ".txt"}:
            txt = path.read_text(encoding="utf-8", errors="ignore").strip()
            return [(1, txt)]
        if ext in {".html", ".htm"}:
            raw_html = path.read_text(encoding="utf-8", errors="ignore")
            raw_html = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw_html, flags=re.I | re.S)
            txt = re.sub(r"<[^>]+>", " ", raw_html)
            txt = re.sub(r"\s+", " ", txt).strip()
            return [(1, txt)] if txt else [(1, "")]
    except Exception:
        return []
    return []


def _strip_b64(text: str) -> str:
    return re.sub(r"data:[^;\s]+;base64,[A-Za-z0-9+/=\s]{80,}", "[image]", text)


def _chunk_text(text: str, max_len: int = 1200) -> list[str]:
    clean = " ".join(_strip_b64(text).split())
    if not clean:
        return []
    # Cap any single page/cell at 12k chars to avoid noise blobs
    clean = clean[:12000]
    chunks = []
    for i in range(0, len(clean), max_len):
        part = clean[i : i + max_len].strip()
        if len(part) >= 25:
            chunks.append(part)
    return chunks


def _ingest_file(conn, module_code: str, path: pathlib.Path, source: str) -> bool:
    if not path.is_file():
        return False
    ext = path.suffix.lower()
    if ext not in SUPPORTED_EXTS:
        return False
    # Skip tiny thumbnails / duplicate verification images
    if ext in {".png", ".jpg", ".jpeg", ".webp"} and any(
        bad in path.name.lower() for bad in ("sheet_", "contact-", "page-", "page_", "cell_", "cover_", "thumb")
    ):
        return False

    fp = str(path.resolve())
    existing = conn.execute("SELECT id, size_bytes FROM documents WHERE file_path = ?", (fp,)).fetchone()
    size_bytes = path.stat().st_size
    if existing and existing["size_bytes"] == size_bytes:
        return False

    mod = _infer_module_from_filename(module_code, path)
    cat = _categorize(path)
    pages = _extract_pages(path)
    total_chars = sum(len(t) for _, t in pages)
    page_count = len(pages) if ext in {".pdf", ".pptx", ".ipynb"} else 1
    title = path.stem.replace("_", " ").strip()
    now_iso = datetime.now().isoformat(timespec="seconds")

    if existing:
        doc_id = existing["id"]
        conn.execute("DELETE FROM doc_chunks WHERE doc_id = ?", (doc_id,))
        conn.execute(
            """
            UPDATE documents
            SET module_code=?, title=?, category=?, source=?, ext=?, pages=?, size_bytes=?, text_chars=?, indexed_at=?
            WHERE id=?
            """,
            (mod, title, cat, source, ext, page_count, size_bytes, total_chars, now_iso, doc_id),
        )
    else:
        cur = conn.execute(
            """
            INSERT INTO documents (module_code, title, category, source, file_path, ext, pages, size_bytes, text_chars, indexed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (mod, title, cat, source, fp, ext, page_count, size_bytes, total_chars, now_iso),
        )
        doc_id = cur.lastrowid

    for pnum, ptxt in pages:
        for chunk in _chunk_text(ptxt):
            conn.execute(
                "INSERT INTO doc_chunks (doc_id, module_code, doc_title, page_num, content) VALUES (?, ?, ?, ?, ?)",
                (doc_id, mod, title, pnum, chunk),
            )
    return True


def run_full_ingestion() -> dict:
    """Lit les documents, les vidéos et les musiques."""
    added_docs = 0
    added_videos = 0
    added_audio = 0

    with db() as conn:
        # L'app portable a pu changer de dossier : on suit ses documents au lieu de les relire
        for r in conn.execute("SELECT id, file_path, module_code FROM documents WHERE source = 'app'").fetchall():
            q = DOCS_DIR / r["module_code"] / pathlib.Path(r["file_path"]).name
            if str(q.resolve()) != r["file_path"]:
                if q.exists():
                    conn.execute("UPDATE documents SET file_path = ? WHERE id = ?", (str(q.resolve()), r["id"]))
                else:
                    conn.execute("DELETE FROM doc_chunks WHERE doc_id = ?", (r["id"],))
                    conn.execute("DELETE FROM documents WHERE id = ?", (r["id"],))
        # 1. Documents fournis, puis ceux de l'étudiant
        for racine, origine in ((DOCS_DIR, "app"), (DRIVE_DIR, "drive")):
            if not racine.exists():
                continue
            for mod_dir in racine.iterdir():
                if not mod_dir.is_dir():
                    continue
                mod_code = mod_dir.name.upper()
                for p in mod_dir.rglob("*"):
                    if any(part.lower() in SKIP_DIR_NAMES for part in p.parts):
                        continue
                    if p.is_file() and _ingest_file(conn, mod_code, p, origine):
                        added_docs += 1

        # 2. Autres dossiers
        for mod_code, folder in LOCAL_STUDY_SOURCES:
            if not folder.exists():
                continue
            for p in folder.rglob("*"):
                if any(part.lower() in SKIP_DIR_NAMES for part in p.parts):
                    continue
                if p.is_file() and _ingest_file(conn, mod_code, p, "local"):
                    added_docs += 1

        # 3. Single local high-value PDFs
        for mod_code, fpath in LOCAL_SINGLE_FILES:
            if fpath.exists() and _ingest_file(conn, mod_code, fpath, "local"):
                added_docs += 1

        # 4. Curated YouTube videos
        if CURATED_VIDEOS_PATH.exists():
            try:
                vids = json.loads(CURATED_VIDEOS_PATH.read_text(encoding="utf-8"))
                for v in vids:
                    cur = conn.execute(
                        """
                        INSERT OR IGNORE INTO videos (module_code, concept_label, video_id, title, channel, duration, url)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            v["module"],
                            v["concept"],
                            v["video_id"],
                            v["title"],
                            v.get("channel", ""),
                            int(v.get("duration") or 0),
                            v["url"],
                        ),
                    )
                    if cur.rowcount > 0:
                        added_videos += 1
            except Exception:
                pass

        # 5. Offline local audio playlist
        manifest_path = AUDIO_DIR / "manifest.json"
        if manifest_path.exists():
            try:
                tracks = json.loads(manifest_path.read_text(encoding="utf-8"))
                for t in tracks:
                    if (AUDIO_DIR / t["file"]).exists():
                        cur = conn.execute(
                            """
                            INSERT OR REPLACE INTO audio_tracks (id, title, category, file_name, duration, source_url)
                            VALUES (?, ?, ?, ?, ?, ?)
                            """,
                            (
                                t["id"],
                                t["title"],
                                t.get("category", "Focus"),
                                t["file"],
                                int(t.get("duration") or 0),
                                t.get("source_url", ""),
                            ),
                        )
                        if cur.rowcount > 0:
                            added_audio += 1
            except Exception:
                pass

        # Also scan any extra audio files dropped in AUDIO_DIR
        for ext_pat in ("*.mp3", "*.m4a", "*.webm", "*.ogg"):
            for af in AUDIO_DIR.glob(ext_pat):
                tid = af.stem
                conn.execute(
                    """
                    INSERT OR IGNORE INTO audio_tracks (id, title, category, file_name, duration, source_url)
                    VALUES (?, ?, 'Perso', ?, 0, '')
                    """,
                    (tid, tid.replace("_", " ").title(), af.name),
                )

        totals = {
            "total_docs": conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0],
            "total_chunks": conn.execute("SELECT COUNT(*) FROM doc_chunks").fetchone()[0],
            "total_videos": conn.execute("SELECT COUNT(*) FROM videos").fetchone()[0],
            "total_audio": conn.execute("SELECT COUNT(*) FROM audio_tracks").fetchone()[0],
            "added_docs": added_docs,
            "added_videos": added_videos,
            "added_audio": added_audio,
        }
    return totals
