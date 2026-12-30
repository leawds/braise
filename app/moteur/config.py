"""Réglages de Braise première année."""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

APP_ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))
EXE_DIR = Path(sys.executable).resolve().parent if getattr(sys, "frozen", False) else APP_ROOT
_PORTABLE_DIR = EXE_DIR / "data"
# Un programme par version (ingé ou L1) : matières, planning, notions, examens
PROGRAMME = json.loads(Path(os.environ.get("BRAISE_PROGRAMME") or APP_ROOT / "programme.json").read_text(encoding="utf-8"))
IS_PORTABLE = False

if os.environ.get("BRAISE_BASE"):
    BASE_DIR = Path(os.environ["BRAISE_BASE"])
elif _PORTABLE_DIR.exists():
    BASE_DIR = _PORTABLE_DIR
    IS_PORTABLE = True
else:
    BASE_DIR = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / PROGRAMME["dossier"]
    IS_PORTABLE = True

VAULT_DIR = BASE_DIR / "vault"
DRIVE_DIR = VAULT_DIR / "drive"
DOCS_DIR = APP_ROOT / "documents"
AUDIO_DIR = VAULT_DIR / "audio"
SCENARIOS_DIR = APP_ROOT / "packs"
DB_PATH = VAULT_DIR / "braise.db"
ENV_PATH = VAULT_DIR / ".env"
CURATED_VIDEOS_PATH = VAULT_DIR / "curated_videos.json"

LOCAL_STUDY_SOURCES: list = []
LOCAL_SINGLE_FILES: list = []

for _d in (VAULT_DIR, DRIVE_DIR, AUDIO_DIR):
    _d.mkdir(parents=True, exist_ok=True)

DEEPSEEK_BASE_URL = "https://api.deepseek.com"
DEEPSEEK_DEFAULT_MODEL = "deepseek-chat"
DEEPSEEK_REASONER_MODEL = "deepseek-reasoner"
DEEPSEEK_BUDGET_USD = 2.00

# Pricing per 1M tokens (USD)
DEEPSEEK_PRICING = {
    "deepseek-chat": {
        "input_miss": 0.27,
        "input_hit": 0.07,
        "output": 1.10,
    },
    "deepseek-reasoner": {
        "input_miss": 0.55,
        "input_hit": 0.14,
        "output": 2.19,
    },
}

# Distractions: games, short-form feeds, pure entertainment (Discord is handled by its own toggle!)
DEFAULT_DISTRACTION_PROCESSES = [
    "robloxplayerbeta.exe",
    "robloxstudiobeta.exe",
    "fortniteclient-win64-shipping.exe",
    "leagueclient.exe",
    "leagueclientux.exe",
    "riotclientservices.exe",
    "steam.exe",
    "epicgameslauncher.exe",
    "valorant.exe",
    "brawlhalla.exe",
]

DISCORD_PROCESSES = ["discord.exe", "discordptb.exe", "discordcanary.exe"]

DEFAULT_DISTRACTION_TITLE_KEYWORDS = [
    "roblox",
    "fortnite",
    "twitch",
    "tiktok",
    "instagram",
    "x.com",
    "twitter",
    "reddit",
    "netflix",
    "facebook",
    "reels",
    "shorts",
]

# Study tools, IDEs, PDF readers, and AI study chats (always welcome in Focus v2)
DEFAULT_ALLOWED_PROCESSES = [
    "python.exe",
    "pythonw.exe",
    "braise.exe",
    "braise ingé.exe",
    "braise l1.exe",
    "code.exe",
    "cursor.exe",
    "claude.exe",
    "t3-code.exe",
    "antigravity.exe",
    "obsidian.exe",
    "notion.exe",
    "acrobat.exe",
    "acrord32.exe",
    "sumatrapdf.exe",
    "foxitpdfreader.exe",
    "winword.exe",
    "powerpnt.exe",
    "excel.exe",
    "onenote.exe",
    "calc.exe",
    "calculatorapp.exe",
    "windowsterminal.exe",
    "powershell.exe",
    "jupyter-lab.exe",
    "msedgewebview2.exe",
]

DEFAULT_STUDY_TITLE_KEYWORDS = [
    "pdf",
    "drive",
    "jupyter",
    "colab",
    "localhost",
    "127.0.0.1",
    "usto",
    "moodle",
    "github",
    "stackoverflow",
    "wikipedia",
    "arxiv",
    "scholar",
    "overleaf",
    "notion",
    "obsidian",
    "kaggle",
    "braise",
]

AI_CHAT_TITLE_KEYWORDS = [
    "claude",
    "chatgpt",
    "openai",
    "deepseek",
    "gemini",
    "perplexity",
    "t3 code",
    "t3.chat",
    "notebooklm",
    "mistral",
    "copilot",
    "antigravity",
]


def load_deepseek_api_key() -> str:
    """Reads DeepSeek API key from env or vault/.env without printing it."""
    key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    if key:
        return key
    if ENV_PATH.exists():
        for line in ENV_PATH.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == "DEEPSEEK_API_KEY":
                return v.strip().strip('"').strip("'")
    return ""


def save_deepseek_api_key(api_key: str) -> None:
    """Persists DeepSeek API key cleanly in vault/.env."""
    lines: list[str] = []
    if ENV_PATH.exists():
        for line in ENV_PATH.read_text(encoding="utf-8", errors="ignore").splitlines():
            if not line.strip().startswith("DEEPSEEK_API_KEY="):
                lines.append(line)
    if api_key.strip():
        lines.append(f"DEEPSEEK_API_KEY={api_key.strip()}")
    ENV_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    os.environ["DEEPSEEK_API_KEY"] = api_key.strip()
