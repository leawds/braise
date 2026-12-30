"""Le programme de la version lancée : tout vient de programme.json."""
from __future__ import annotations

from .config import PROGRAMME

MODULES = PROGRAMME["modules"]
CONCEPTS = [tuple(x) for x in PROGRAMME["notions"]]
STARTER_FLASHCARDS: list = []
BOSS_EXAMS = PROGRAMME["examens"]
SCHEDULE_PLAN = PROGRAMME["plan"]
PHASES = PROGRAMME["phases"]
