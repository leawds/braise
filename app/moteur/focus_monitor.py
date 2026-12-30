"""Native Windows Flexible Focus Monitor v2 (Coop / Balanced / Hardcore + Whitelist-First).

Tracks active foreground window + process every 1.2s during a focus session,
computes live Focus Integrity %, supports Discord + AI chats + custom whitelists,
and NEVER steals focus unless explicit 'hardcore' mode is chosen on a blacklisted distraction.
"""
from __future__ import annotations

import ctypes
import json
import re
import threading
import time
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Callable, Optional

import psutil
import win32gui
import win32process

from .config import (
    AI_CHAT_TITLE_KEYWORDS,
    DEFAULT_ALLOWED_PROCESSES,
    DEFAULT_DISTRACTION_PROCESSES,
    DEFAULT_DISTRACTION_TITLE_KEYWORDS,
    DEFAULT_STUDY_TITLE_KEYWORDS,
    DISCORD_PROCESSES,
)


@dataclass
class FocusSnapshot:
    active: bool = False
    paused: bool = False
    session_id: Optional[int] = None
    slot_id: Optional[str] = None
    module_code: Optional[str] = None
    title: str = ""
    strictness: str = "coop"         # coop | balanced | hardcore
    display_mode: str = "pill"       # pill | libre | sanctuaire
    allow_discord: bool = True
    allow_ai_chats: bool = True
    planned_sec: int = 3000
    elapsed_sec: float = 0.0
    focused_sec: float = 0.0
    distracted_sec: float = 0.0
    focus_score: float = 100.0
    distraction_strikes: int = 0
    last_breach_app: Optional[str] = None
    last_breach_title: Optional[str] = None
    last_breach_ts: float = 0.0
    current_app: str = "Braise"
    current_window_title: str = ""
    current_status: str = "focused"  # focused | deep_work | distraction | neutral
    app_seconds: dict[str, float] = field(default_factory=dict)
    distraction_log: list[dict] = field(default_factory=list)


class FocusMonitor:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._state = FocusSnapshot()
        self._stop_evt = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self._last_tick = 0.0
        self._continuous_distraction_sec = 0.0
        self._reclaim_callback: Optional[Callable[[], None]] = None
        self._breach_app: Optional[str] = None
        self._app_window_title_hint = "Braise"
        self._distraction_procs = set(DEFAULT_DISTRACTION_PROCESSES)
        self._discord_procs = set(DISCORD_PROCESSES)
        self._distraction_keywords = list(DEFAULT_DISTRACTION_TITLE_KEYWORDS)
        self._allowed_procs = set(DEFAULT_ALLOWED_PROCESSES)
        self._study_keywords = list(DEFAULT_STUDY_TITLE_KEYWORDS)
        self._ai_keywords = list(AI_CHAT_TITLE_KEYWORDS)
        self._custom_whitelist: list[str] = []
        self._allow_discord = True
        self._allow_ai_chats = True

    def set_reclaim_callback(self, cb: Callable[[], None]) -> None:
        self._reclaim_callback = cb

    def load_rules_from_settings(self, settings: dict[str, str]) -> None:
        extra = []
        wl = []
        try:
            extra = json.loads(settings.get("extra_distractions") or "[]")
        except Exception:
            extra = []
        try:
            wl = json.loads(settings.get("custom_whitelist") or "[]")
        except Exception:
            wl = []
        self.update_rules(
            extra_distractions=extra,
            custom_whitelist=wl,
            strictness=settings.get("strictness"),
            allow_discord=settings.get("allow_discord", "1") != "0",
            allow_ai_chats=settings.get("allow_ai_chats", "1") != "0",
            display_mode=settings.get("focus_display_mode"),
        )

    def update_rules(
        self,
        extra_distractions: list[str] | None = None,
        custom_whitelist: list[str] | None = None,
        strictness: str | None = None,
        allow_discord: bool | None = None,
        allow_ai_chats: bool | None = None,
        display_mode: str | None = None,
    ) -> None:
        with self._lock:
            if extra_distractions is not None:
                self._distraction_keywords = list(
                    dict.fromkeys(
                        DEFAULT_DISTRACTION_TITLE_KEYWORDS
                        + [x.strip().lower() for x in extra_distractions if x.strip()]
                    )
                )
            if custom_whitelist is not None:
                self._custom_whitelist = [x.strip().lower() for x in custom_whitelist if x.strip()]
            if strictness in ("coop", "balanced", "hardcore", "chill"):
                self._state.strictness = "coop" if strictness == "chill" else strictness
            if allow_discord is not None:
                self._allow_discord = bool(allow_discord)
                self._state.allow_discord = bool(allow_discord)
            if allow_ai_chats is not None:
                self._allow_ai_chats = bool(allow_ai_chats)
                self._state.allow_ai_chats = bool(allow_ai_chats)
            if display_mode in ("pill", "libre", "hud", "sanctuaire"):
                self._state.display_mode = "pill" if display_mode == "hud" else display_mode

    def start(
        self,
        session_id: int,
        slot_id: Optional[str],
        module_code: str,
        title: str,
        planned_sec: int,
        strictness: str = "coop",
        display_mode: str = "pill",
        allow_discord: Optional[bool] = None,
        allow_ai_chats: Optional[bool] = None,
    ) -> dict:
        if strictness == "chill":
            strictness = "coop"
        if strictness not in ("coop", "balanced", "hardcore"):
            strictness = "coop"
        if display_mode == "hud":
            display_mode = "pill"
        if display_mode not in ("pill", "libre", "sanctuaire"):
            display_mode = "pill"

        with self._lock:
            if allow_discord is not None:
                self._allow_discord = bool(allow_discord)
            if allow_ai_chats is not None:
                self._allow_ai_chats = bool(allow_ai_chats)
            self._state = FocusSnapshot(
                active=True,
                paused=False,
                session_id=session_id,
                slot_id=slot_id,
                module_code=module_code,
                title=title,
                strictness=strictness,
                display_mode=display_mode,
                allow_discord=self._allow_discord,
                allow_ai_chats=self._allow_ai_chats,
                planned_sec=planned_sec,
                elapsed_sec=0.0,
                focused_sec=0.0,
                distracted_sec=0.0,
                focus_score=100.0,
                distraction_strikes=0,
                app_seconds=defaultdict(float),
                distraction_log=[],
            )
            self._last_tick = time.monotonic()
            self._continuous_distraction_sec = 0.0
            self._breach_app = None

        self._stop_evt.clear()
        if self._thread is None or not self._thread.is_alive():
            self._thread = threading.Thread(target=self._loop, daemon=True)
            self._thread.start()
        return self.snapshot()

    def pause_toggle(self) -> dict:
        with self._lock:
            if not self._state.active:
                return self._serialize_locked()
            self._state.paused = not self._state.paused
            self._last_tick = time.monotonic()
            self._continuous_distraction_sec = 0.0
            self._breach_app = None
            return self._serialize_locked()

    def stop(self) -> dict:
        with self._lock:
            snap = self._serialize_locked()
            self._state.active = False
            self._state.paused = False
        self._stop_evt.set()
        return snap

    def snapshot(self) -> dict:
        with self._lock:
            return self._serialize_locked()

    def _serialize_locked(self) -> dict:
        s = self._state
        top_apps = sorted(
            [{"app": k, "seconds": round(v, 1)} for k, v in s.app_seconds.items()],
            key=lambda x: x["seconds"],
            reverse=True,
        )[:8]
        return {
            "active": s.active,
            "paused": s.paused,
            "session_id": s.session_id,
            "slot_id": s.slot_id,
            "module_code": s.module_code,
            "title": s.title,
            "strictness": s.strictness,
            "display_mode": s.display_mode,
            "allow_discord": s.allow_discord,
            "allow_ai_chats": s.allow_ai_chats,
            "planned_sec": s.planned_sec,
            "elapsed_sec": round(s.elapsed_sec, 1),
            "remaining_sec": max(0, int(round(s.planned_sec - s.elapsed_sec))),
            "focused_sec": round(s.focused_sec, 1),
            "distracted_sec": round(s.distracted_sec, 1),
            "focus_score": round(s.focus_score, 1),
            "distraction_strikes": s.distraction_strikes,
            "last_breach_app": s.last_breach_app,
            "last_breach_title": s.last_breach_title,
            "last_breach_ts": s.last_breach_ts,
            "current_app": s.current_app,
            "current_window_title": s.current_window_title,
            "current_status": s.current_status,
            "top_apps": top_apps,
            "distraction_log": s.distraction_log[-15:],
        }

    def _get_foreground_info(self) -> tuple[str, str]:
        try:
            hwnd = win32gui.GetForegroundWindow()
            if not hwnd:
                return ("idle", "")
            title = win32gui.GetWindowText(hwnd) or ""
            _, pid = win32process.GetWindowThreadProcessId(hwnd)
            if pid <= 0:
                return ("system", title)
            proc_name = psutil.Process(pid).name().lower()
            return (proc_name, title)
        except Exception:
            return ("unknown", "")

    def _classify(self, proc_name: str, win_title: str) -> str:
        t_low = win_title.lower()
        p_low = proc_name.lower()

        # 1. Braise itself & its floating Braise Pill
        if t_low in ("braise", "braisepill") or p_low in ("braise.exe"):
            return "focused"

        # 2. User's custom whitelist (matches process name or window title)
        for wl in self._custom_whitelist:
            if wl and (wl in p_low or wl in t_low):
                return "deep_work"

        # 3. Discord handling (explicit user toggle!)
        if p_low in self._discord_procs or "discord" in t_low:
            return "deep_work" if self._allow_discord else "distraction"

        # 4. AI study chats (Claude, ChatGPT, DeepSeek, Gemini, T3 Code, NotebookLM, etc.)
        if self._allow_ai_chats:
            if any(k in t_low or k in p_low for k in self._ai_keywords):
                return "deep_work"

        # 5. Hard-blacklisted games / entertainment processes
        if p_low in self._distraction_procs:
            return "distraction"

        # 6. Blacklisted title keywords (TikTok, Reels, Shorts, Instagram, Twitch, Netflix...)
        for kw in self._distraction_keywords:
            if kw == "discord":
                continue
            if re.search(r"(?<![\w])" + re.escape(kw) + r"(?![\w])", t_low):
                return "distraction"

        # 7. Allowed study & dev tools
        if p_low in self._allowed_procs:
            return "deep_work"

        # 8. Browsers on study sites / PDFs / Drive / GitHub / Jupyter / USTO
        if any(b in p_low for b in ("chrome", "msedge", "firefox", "opera", "brave", "comet", "arc", "zen")):
            if any(k in t_low for k in self._study_keywords):
                return "deep_work"
            # Study YouTube inside browser is neutral in coop/balanced, distraction only in hardcore
            if "youtube" in t_low and self._state.strictness == "hardcore":
                return "distraction"
            return "neutral"

        return "neutral"

    def _reclaim_focus(self) -> None:
        if self._reclaim_callback:
            try:
                self._reclaim_callback()
                return
            except Exception:
                pass
        try:
            hwnd = win32gui.FindWindow(None, self._app_window_title_hint)
            if hwnd:
                ctypes.windll.user32.ShowWindow(hwnd, 9)
                ctypes.windll.user32.SetForegroundWindow(hwnd)
        except Exception:
            pass

    def _loop(self) -> None:
        while not self._stop_evt.is_set():
            time.sleep(1.2)
            now = time.monotonic()
            proc_name, win_title = self._get_foreground_info()
            status = self._classify(proc_name, win_title)
            should_reclaim = False

            with self._lock:
                if not self._state.active:
                    break
                if self._state.paused:
                    self._last_tick = now
                    continue

                dt = min(3.0, max(0.0, now - self._last_tick))
                self._last_tick = now
                self._state.elapsed_sec += dt
                self._state.current_app = proc_name
                self._state.current_window_title = win_title[:120]
                self._state.current_status = status

                display_app = "Braise" if status == "focused" else proc_name.replace(".exe", "")
                self._state.app_seconds[display_app] = self._state.app_seconds.get(display_app, 0.0) + dt

                if status in ("focused", "deep_work"):
                    self._state.focused_sec += dt
                    self._continuous_distraction_sec = 0.0
                    self._breach_app = None
                elif status == "distraction":
                    self._state.distracted_sec += dt
                    self._continuous_distraction_sec += dt
                    if self._continuous_distraction_sec >= 3.6 and self._breach_app == display_app:
                        if self._state.strictness == "hardcore" and self._continuous_distraction_sec >= 7.0:
                            self._continuous_distraction_sec = 3.6
                            should_reclaim = True
                    elif self._continuous_distraction_sec >= 3.6:
                        self._breach_app = display_app
                        self._state.distraction_strikes += 1
                        self._state.last_breach_app = display_app
                        self._state.last_breach_title = win_title[:90]
                        self._state.last_breach_ts = time.time()
                        self._state.distraction_log.append({
                            "ts": time.strftime("%H:%M:%S"),
                            "app": display_app,
                            "title": win_title[:90],
                        })
                        if self._state.strictness == "hardcore":
                            should_reclaim = True
                else:
                    # Neutral counts generously in Coop mode so multitasking doesn't unfairly punish study
                    weight = 0.82 if self._state.strictness == "coop" else (0.70 if self._state.strictness == "balanced" else 0.60)
                    self._state.focused_sec += dt * weight
                    self._continuous_distraction_sec = 0.0
                    self._breach_app = None

                total = max(1.0, self._state.elapsed_sec)
                raw_score = (self._state.focused_sec / total) * 100.0
                strike_cost = 4.0 if self._state.strictness == "hardcore" else (2.5 if self._state.strictness == "balanced" else 1.5)
                penalty = self._state.distraction_strikes * strike_cost
                self._state.focus_score = max(0.0, min(100.0, raw_score - penalty))

            if should_reclaim:
                self._reclaim_focus()


monitor = FocusMonitor()
