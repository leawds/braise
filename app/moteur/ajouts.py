"""Ce que Braise ajoute au moteur : planning commun, textes sobres, mise à jour de la base existante."""
from __future__ import annotations

import json
import re
import shutil
import sqlite3
import time
from datetime import datetime

from .config import DB_PATH, PROGRAMME, VAULT_DIR
from .database import db

PLAN, PHASES = PROGRAMME["plan"], PROGRAMME["phases"]
NOMS = {c: m["name"] for c, m in PROGRAMME["modules"].items()}


def sauvegarder_base() -> None:
    """Une copie de la base par jour, les sept dernières gardées."""
    if not DB_PATH.exists():
        return
    d = VAULT_DIR / "sauvegardes"
    d.mkdir(exist_ok=True)
    cible = d / f"base-{datetime.now():%Y-%m-%d}.db"
    if not cible.exists():
        a, b = sqlite3.connect(str(DB_PATH)), sqlite3.connect(str(cible))
        with b:
            a.backup(b)
        a.close()
        b.close()
    for vieux in sorted(d.glob("base-*.db"))[:-7]:
        vieux.unlink()


def preparer() -> None:
    with db() as c:
        # Une nouvelle version de l'app apporte ses sujets corrigés sans toucher aux notes
        for x in PROGRAMME["examens"]:
            c.execute("UPDATE exams SET title = ?, source = ?, questions_json = ? WHERE id = ?", (x["title"], x["source"], json.dumps(x["questions"], ensure_ascii=False), x["id"]))
        # Une session interrompue par une fermeture brutale ne reste pas ouverte
        c.execute("UPDATE focus_sessions SET ended_at = started_at WHERE ended_at IS NULL")
        # Migration douce vers Pilule Flottante Braise par défaut
        if not c.execute("SELECT 1 FROM settings WHERE key = 'focus_v2_migrated'").fetchone():
            c.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('strictness', 'coop')")
            c.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('focus_display_mode', 'pill')")
            c.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('allow_discord', '1')")
            c.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('allow_ai_chats', '1')")
            c.execute("INSERT OR IGNORE INTO settings (key, value) VALUES ('custom_whitelist', '[]')")
            c.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('focus_v2_migrated', '1')")
        if not c.execute("SELECT 1 FROM settings WHERE key = 'pill_v2_migrated'").fetchone():
            c.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('focus_display_mode', 'pill')")
            c.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('pill_v2_migrated', '1')")


MOIS = "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split()
_ID = re.compile(r"^1(?=.*[a-z][A-Z])(?=.*\d)[\w -]{30,34}$")

def _vrai_titre(titre: str, texte: str) -> str:
    if _ID.match(titre):
        return (texte[:64].rsplit(" ", 1)[0] if len(texte) > 20 else "") or titre
    if m := re.match(r"^20(\d\d)(\d\d)(\d\d)[ _](\d\d)(\d\d)(\d\d)$", titre):
        return f"Photo du {int(m[3])} {MOIS[int(m[2]) - 1]}, {m[4]}h{m[5]}:{m[6]}"
    if m := re.match(r"^\d{8,9} \d{12,} (\d{3})\d+ n$", titre):
        return f"Photo {m[1]}"
    if re.match(r"^\d{1,2}$", titre):
        return f"Partie {titre}"
    return titre[:1].upper() + titre[1:]


def ranger_documents() -> None:
    """Vrais titres, bon module, et aucun papier personnel dans les cours ni dans ce que lit le tuteur."""
    with db() as c:
        for d in [dict(r) for r in c.execute("SELECT id, title, module_code, category, ext FROM documents").fetchall()]:
            r = c.execute("SELECT content FROM doc_chunks WHERE doc_id = ? ORDER BY page_num LIMIT 1", (d["id"],)).fetchone()
            texte = re.sub(r"\s+", " ", (r["content"] if r else "") or "").strip()
            if "Agence CNAS" in texte:
                c.execute("DELETE FROM doc_chunks WHERE doc_id = ?", (d["id"],))
                c.execute("DELETE FROM documents WHERE id = ?", (d["id"],))
                continue
            titre, mod, cat = _vrai_titre(d["title"], texte), d["module_code"], d["category"]
            if d["ext"] in (".jpg", ".jpeg", ".png", ".webp") and titre.startswith(("Photo", "Partie")):
                titre, cat = titre.replace("Partie", "Page"), "scan"
            if _ID.match(d["title"]):
                cat = "cours"
            elif re.search(r"\b(Exam|Session|Assessment|TestForm|Test\d?)\b", d["title"]) and "Fiche" not in d["title"]:
                cat = "exam"
            elif d["title"].startswith("Fiche Revision"):
                cat = "fiche"
            elif m := re.match(r"(td|tp)\W?\d", d["title"], re.I):
                cat = m[1].lower()
            if (titre, mod, cat) != (d["title"], d["module_code"], d["category"]):
                c.execute("UPDATE documents SET title = ?, module_code = ?, category = ? WHERE id = ?", (titre, mod, cat, d["id"]))
                c.execute("UPDATE doc_chunks SET doc_title = ?, module_code = ? WHERE doc_id = ?", (titre, mod, d["id"]))


def nettoyer_documents(docs: list[dict], c) -> list[dict]:
    """Retire les doublons, puis trie comme on lit : Partie 2 avant Partie 10."""
    vus, out = set(), []
    for d in sorted(docs, key=lambda x: (x["source"] != "drive", len(x["title"]))):
        cle = (d["size_bytes"], d["pages"], d["ext"])
        if cle not in vus:
            vus.add(cle)
            out.append(d)
    return sorted(out, key=lambda x: [(0, int(p), "") if p.isdigit() else (1, 0, p) for p in re.split(r"(\d+)", x["title"].lower()) if p])


def noter_notions(c, module: str, questions: list[dict], notes: list[float]) -> None:
    """Seules les notions réellement interrogées bougent : 60 % d'acquis, 40 % de la réponse du jour."""
    now = datetime.now().isoformat(timespec="seconds")
    for q, n in zip(questions, notes):
        cid = q.get("concept_id")
        if cid:
            c.execute(
                "UPDATE concepts SET mastery = MIN(100.0, MAX(0.0, mastery * 0.6 + ? * 0.4)), verified_count = verified_count + 1, last_verified_at = ? WHERE id = ? AND module_code = ?",
                (float(n), now, cid, module),
            )


def carte(c, module: str, front: str, back: str, source: str) -> int:
    front, back = (front or "").strip(), (back or "").strip()
    if not front or not back:
        return 0
    return c.execute("INSERT OR IGNORE INTO srs_cards (module_code, front, back, source, due_at) VALUES (?, ?, ?, ?, ?)", (module, front, back, source, time.time())).rowcount
