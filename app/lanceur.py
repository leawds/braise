"""Braise : fenêtre Windows native + pilule flottante toujours au-dessus de l'écran.

La pilule démarre réduite (compacte), se déplie au format normal uniquement au survol (hover),
s'ouvre en panneau complet au clic sur la flèche, et se déplace librement au glisser-déposer (120 Hz Win32).
"""
import ctypes
import json
import os
import socket
import sys
import threading
import time
from ctypes import wintypes
from pathlib import Path

_HERE = Path(__file__).resolve().parent
if str(_HERE) not in sys.path:
    sys.path.insert(0, str(_HERE))

GELE = getattr(sys, "frozen", False)
if (GELE or sys.executable.lower().endswith("pythonw.exe")) and sys.stdout is None:
    sys.stdout = sys.stderr = open(os.devnull, "w", encoding="utf-8")

u32 = ctypes.windll.user32
gdi32 = ctypes.windll.gdi32
dwm = ctypes.windll.dwmapi

u32.FindWindowW.restype = ctypes.c_void_p
u32.GetWindowLongW.restype = ctypes.c_long
u32.SetWindowLongW.restype = ctypes.c_long
u32.GetAsyncKeyState.restype = ctypes.c_short
gdi32.CreateRoundRectRgn.restype = ctypes.c_void_p

sys.path.insert(0, str(_HERE))
from moteur.config import PROGRAMME  # noqa: E402

TITRE = PROGRAMME["titre"]
TITRE_PILL = TITRE + " pilule"

HWND_TOPMOST = ctypes.c_void_p(-1)
SWP_NOSIZE = 0x0001
SWP_NOMOVE = 0x0002
SWP_NOACTIVATE = 0x0010
SWP_SHOWWINDOW = 0x0040
GWL_EXSTYLE = -20
WS_EX_TOOLWINDOW = 0x00000080
WS_EX_APPWINDOW = 0x00040000
VK_LBUTTON = 0x01

# Logical pixel dimensions for the 3 pill states
COMPACT_W = 104
COMPACT_H = 30
COMPACT_R = 15

PILL_W = 308
PILL_H = 42
PILL_R = 21

CARD_W = 348
CARD_H = 382
CARD_R = 22

TOP_MARGIN = 10
HOVER_COLLAPSE_DELAY = 0.34


def montrer(h):
    if u32.IsIconic(ctypes.c_void_p(h)):
        u32.ShowWindow(ctypes.c_void_p(h), 9)
    u32.keybd_event(0x12, 0, 0, 0)
    u32.keybd_event(0x12, 0, 2, 0)
    u32.SetForegroundWindow(ctypes.c_void_p(h))


def _dpi_scale(h) -> float:
    try:
        dpi = u32.GetDpiForWindow(ctypes.c_void_p(h))
        if dpi and dpi >= 96:
            return dpi / 96.0
    except Exception:
        pass
    return 1.0


def _get_work_area():
    rect = wintypes.RECT()
    if u32.SystemParametersInfoW(0x0030, 0, ctypes.byref(rect), 0):
        return (rect.left, rect.top, rect.right, rect.bottom)
    return (0, 0, u32.GetSystemMetrics(0), u32.GetSystemMetrics(1))


def _get_virtual_bounds():
    vx = u32.GetSystemMetrics(76)
    vy = u32.GetSystemMetrics(77)
    vw = u32.GetSystemMetrics(78)
    vh = u32.GetSystemMetrics(79)
    if vw > 0 and vh > 0:
        return (vx, vy, vx + vw, vy + vh)
    return _get_work_area()


def _get_rect(h):
    rect = wintypes.RECT()
    if u32.GetWindowRect(ctypes.c_void_p(h), ctypes.byref(rect)):
        return (rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top)
    return None


def _get_cursor_pos():
    pt = wintypes.POINT()
    if u32.GetCursorPos(ctypes.byref(pt)):
        return (pt.x, pt.y)
    return None


def _apply_pill_style_and_rgn(h, w_px: int, h_px: int, radius_px: int):
    """Applies WS_EX_TOOLWINDOW (skip taskbar) + exact rounded capsule clip region."""
    if not h:
        return
    try:
        ex = u32.GetWindowLongW(ctypes.c_void_p(h), GWL_EXSTYLE)
        ex = (ex | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW
        u32.SetWindowLongW(ctypes.c_void_p(h), GWL_EXSTYLE, ex)
    except Exception:
        pass
    try:
        rgn = gdi32.CreateRoundRectRgn(
            0, 0, int(w_px) + 1, int(h_px) + 1, int(radius_px * 2), int(radius_px * 2)
        )
        if rgn:
            u32.SetWindowRgn(ctypes.c_void_p(h), ctypes.c_void_p(rgn), True)
    except Exception:
        pass


def main():
    ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(PROGRAMME["identifiant"])
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.CreateMutexW(None, False, PROGRAMME["identifiant"])
    if ctypes.get_last_error() == 183:
        h = u32.FindWindowW(None, TITRE)
        if h:
            montrer(h)
        return

    import uvicorn
    import webview
    from moteur import server
    from moteur.config import BASE_DIR, VAULT_DIR

    s = socket.socket()
    try:
        s.bind(("127.0.0.1", int(os.environ.get("BRAISE_PORT") or PROGRAMME["port"])))
    except OSError:
        s = socket.socket()
        s.bind(("127.0.0.1", 0))
    url = f"http://127.0.0.1:{s.getsockname()[1]}/"
    srv = uvicorn.Server(uvicorn.Config(server.app, log_level="error", access_log=False))
    threading.Thread(target=srv.run, kwargs={"sockets": [s]}, daemon=True).start()
    pret = False
    for _ in range(300):
        if srv.started:
            pret = True
            break
        time.sleep(0.05)
    if not pret:
        u32.MessageBoxW(
            None,
            "Le moteur de Braise n'a pas démarré. Vérifie que le dossier data est accessible, puis réessaie.",
            TITRE,
            0x10,
        )
        return

    pill_pos_file = Path(VAULT_DIR) / "pill_pos.json"
    pill_lock = threading.Lock()

    wa_l, wa_t, wa_r, _ = _get_work_area()
    default_cx = wa_l + (wa_r - wa_l) // 2
    default_y = wa_t + TOP_MARGIN

    def _load_pill_anchor():
        vl, vt, vr, vb = _get_virtual_bounds()
        try:
            saved = json.loads(pill_pos_file.read_text(encoding="utf-8"))
            if "cx" in saved and "y" in saved:
                cx, sy = int(saved["cx"]), int(saved["y"])
            elif "x" in saved and "y" in saved:
                # Backward-compat with older pill_pos.json storing left x
                cx, sy = int(saved["x"]) + PILL_W // 2, int(saved["y"])
            else:
                return (default_cx, default_y)
            cx = max(vl + 80, min(vr - 80, cx))
            sy = max(vt + 4, min(vb - 60, sy))
            return (cx, sy)
        except Exception:
            return (default_cx, default_y)

    def _save_pill_anchor(cx: int, y: int):
        try:
            pill_pos_file.write_text(
                json.dumps({"cx": int(cx), "y": int(y)}), encoding="utf-8"
            )
        except Exception:
            pass

    init_cx, init_y = _load_pill_anchor()

    # Window 1: Main Braise App
    f = webview.create_window(
        TITRE,
        url,
        width=1360,
        height=860,
        min_size=(820, 580),
        background_color="#1d0f12",
        text_select=True,
    )

    # Window 2: Frameless Always-on-Top Floating Pill (starts compact!)
    pill_win = webview.create_window(
        TITRE_PILL,
        f"{url}pill.html",
        width=COMPACT_W,
        height=COMPACT_H,
        x=init_cx - COMPACT_W // 2,
        y=init_y,
        min_size=(84, 26),
        resizable=False,
        frameless=True,
        easy_drag=False,
        shadow=False,
        focus=False,
        on_top=True,
        hidden=True,
        background_color="#141416",
    )

    etat = {
        "plein": False,
        "pill_visible": False,
        "pill_hovered": False,
        "pill_expanded": False,
        "dragging": False,
        "pill_cx": init_cx,
        "pill_y": init_y,
        "pill_mode": "compact",
        "hover_leave_since": None,
        "closing": False,
    }

    def poignee():
        return u32.FindWindowW(None, TITRE)

    def poignee_pill():
        return u32.FindWindowW(None, TITRE_PILL)

    def _set_fullscreen_raw(oui: bool):
        if bool(oui) != etat["plein"]:
            etat["plein"] = bool(oui)
            try:
                f.toggle_fullscreen()
            except Exception:
                pass

    def _desired_pill_mode() -> str:
        if etat["pill_expanded"]:
            return "card"
        if etat["pill_hovered"] or etat["dragging"]:
            return "normal"
        return "compact"

    def _notify_pill_dom(mode: str):
        try:
            pill_win.evaluate_js(f"window.__setPillMode && window.__setPillMode('{mode}')")
        except Exception:
            pass

    def _apply_pill_geometry(show: bool = True, load_saved: bool = False):
        """Sizes and anchors the pill symmetrically around (pill_cx, pill_y)."""
        h_p = poignee_pill()
        if not h_p:
            return
        mode = _desired_pill_mode()
        etat["pill_mode"] = mode

        if load_saved:
            etat["pill_cx"], etat["pill_y"] = _load_pill_anchor()

        sc = _dpi_scale(h_p)
        if mode == "card":
            w_log, h_log, r_log = CARD_W, CARD_H, CARD_R
        elif mode == "normal":
            w_log, h_log, r_log = PILL_W, PILL_H, PILL_R
        else:
            w_log, h_log, r_log = COMPACT_W, COMPACT_H, COMPACT_R

        w_px = int(round(w_log * sc))
        h_px = int(round(h_log * sc))
        rad_px = int(round(r_log * sc))

        vl, vt, vr, vb = _get_virtual_bounds()
        px = int(round(etat["pill_cx"] - w_px / 2))
        py = int(round(etat["pill_y"]))
        px = max(vl + 4, min(vr - w_px - 4, px))
        py = max(vt + 4, min(vb - h_px - 4, py))

        _notify_pill_dom(mode)
        _apply_pill_style_and_rgn(h_p, w_px, h_px, rad_px)
        flags = SWP_NOACTIVATE | (SWP_SHOWWINDOW if show else 0)
        u32.SetWindowPos(ctypes.c_void_p(h_p), HWND_TOPMOST, px, py, w_px, h_px, flags)

    def pill_show(show: bool, expanded: bool | None = None):
        if etat["closing"]:
            return
        with pill_lock:
            if expanded is not None:
                etat["pill_expanded"] = bool(expanded)
            if show:
                first_show = not etat["pill_visible"]
                etat["pill_visible"] = True
                if first_show:
                    etat["pill_hovered"] = False
                    etat["hover_leave_since"] = None
                try:
                    pill_win.show()
                except Exception:
                    pass
                time.sleep(0.03)
                _apply_pill_geometry(show=True, load_saved=first_show)
            else:
                etat["pill_visible"] = False
                etat["pill_expanded"] = False
                etat["pill_hovered"] = False
                etat["dragging"] = False
                etat["hover_leave_since"] = None
                _save_pill_anchor(etat["pill_cx"], etat["pill_y"])
                try:
                    pill_win.hide()
                except Exception:
                    pass

    def pill_toggle_card(expanded: bool):
        with pill_lock:
            etat["pill_expanded"] = bool(expanded)
            if not expanded:
                # Re-check hover naturally after collapsing card
                etat["hover_leave_since"] = None
            if etat["pill_visible"]:
                _apply_pill_geometry(show=True, load_saved=False)

    def pill_hover(active: bool):
        with pill_lock:
            if not etat["pill_visible"] or etat["dragging"]:
                return
            if active:
                etat["hover_leave_since"] = None
                if not etat["pill_hovered"]:
                    etat["pill_hovered"] = True
                    if not etat["pill_expanded"]:
                        _apply_pill_geometry(show=True, load_saved=False)
            else:
                if etat["hover_leave_since"] is None:
                    etat["hover_leave_since"] = time.monotonic()

    def pill_get_mode() -> str:
        return etat["pill_mode"]

    def pill_drag_start():
        """Smooth 120 Hz pure-Win32 drag tracking (works reliably across WebView2 & multi-monitor)."""
        if etat["dragging"] or not etat["pill_visible"]:
            return
        h_p = poignee_pill()
        if not h_p:
            return
        cur0 = _get_cursor_pos()
        rect0 = _get_rect(h_p)
        if not cur0 or not rect0:
            return

        etat["dragging"] = True
        etat["pill_hovered"] = True
        etat["hover_leave_since"] = None

        ox = rect0[0] - cur0[0]
        oy = rect0[1] - cur0[1]
        ww, wh = rect0[2], rect0[3]

        def _drag_loop():
            vl, vt, vr, vb = _get_virtual_bounds()
            last_x, last_y = rect0[0], rect0[1]
            t_start = time.monotonic()
            try:
                while not etat["closing"] and (time.monotonic() - t_start) < 30.0:
                    if not (u32.GetAsyncKeyState(VK_LBUTTON) & 0x8000):
                        break
                    pt = _get_cursor_pos()
                    if pt:
                        nx = max(vl + 4, min(vr - ww - 4, pt[0] + ox))
                        ny = max(vt + 4, min(vb - wh - 4, pt[1] + oy))
                        if nx != last_x or ny != last_y:
                            last_x, last_y = nx, ny
                            u32.SetWindowPos(
                                ctypes.c_void_p(h_p),
                                HWND_TOPMOST,
                                nx,
                                ny,
                                0,
                                0,
                                SWP_NOSIZE | SWP_NOACTIVATE,
                            )
                    time.sleep(0.008)
            finally:
                with pill_lock:
                    r_end = _get_rect(h_p)
                    if r_end:
                        etat["pill_cx"] = r_end[0] + r_end[2] // 2
                        etat["pill_y"] = r_end[1]
                        _save_pill_anchor(etat["pill_cx"], etat["pill_y"])
                    etat["dragging"] = False
                    etat["hover_leave_since"] = None

        threading.Thread(target=_drag_loop, daemon=True).start()

    def appliquer_mode(mode: str):
        """Modes: 'pill' (pilule au-dessus de l'écran), 'libre' (pas de plein écran), 'sanctuaire' (Plein écran)."""
        if mode == "sanctuaire":
            pill_show(False)
            _set_fullscreen_raw(True)
        elif mode in ("pill", "hud"):
            _set_fullscreen_raw(False)
            pill_show(True, expanded=False)
        else:
            _set_fullscreen_raw(False)
            pill_show(False)

    def plein(oui, devant=False):
        _set_fullscreen_raw(bool(oui))

    def revenir():
        h = poignee()
        if h:
            montrer(h)

    def trigger_finish_in_main():
        revenir()
        try:
            f.evaluate_js("window.__braiseFinishSession && window.__braiseFinishSession()")
        except Exception:
            pass

    server.register_window_hooks(
        set_fullscreen=plein,
        set_mode=appliquer_mode,
        reclaim=revenir,
        pill_show=pill_show,
        pill_toggle_card=pill_toggle_card,
        pill_drag_start=pill_drag_start,
        pill_hover=pill_hover,
        pill_get_mode=pill_get_mode,
        pill_finish=trigger_finish_in_main,
        pill_open_main=revenir,
    )

    # Watcher thread:
    # - 60ms cursor hover check (guarantees instant expand on hover & reliable collapse on leave)
    # - 1200ms topmost reassert
    def _pill_watcher_loop():
        last_topmost = 0.0
        while not etat["closing"]:
            time.sleep(0.06)
            if not etat["pill_visible"] or etat["dragging"]:
                continue
            h_p = poignee_pill()
            if not h_p:
                continue

            now = time.monotonic()
            if now - last_topmost >= 1.2:
                last_topmost = now
                u32.SetWindowPos(
                    ctypes.c_void_p(h_p),
                    HWND_TOPMOST,
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                )

            if etat["pill_expanded"]:
                continue

            pt = _get_cursor_pos()
            rect = _get_rect(h_p)
            if not pt or not rect:
                continue

            mx, my = pt
            rx, ry, rw, rh = rect
            inside = (rx - 4 <= mx <= rx + rw + 4) and (ry - 4 <= my <= ry + rh + 4)

            if inside:
                etat["hover_leave_since"] = None
                if not etat["pill_hovered"]:
                    with pill_lock:
                        if etat["pill_visible"] and not etat["dragging"] and not etat["pill_expanded"]:
                            etat["pill_hovered"] = True
                            _apply_pill_geometry(show=True, load_saved=False)
            else:
                if etat["pill_hovered"]:
                    if etat["hover_leave_since"] is None:
                        etat["hover_leave_since"] = now
                    elif (now - etat["hover_leave_since"]) >= HOVER_COLLAPSE_DELAY:
                        with pill_lock:
                            if etat["pill_visible"] and not etat["dragging"] and not etat["pill_expanded"]:
                                etat["pill_hovered"] = False
                                etat["hover_leave_since"] = None
                                _apply_pill_geometry(show=True, load_saved=False)

    threading.Thread(target=_pill_watcher_loop, daemon=True).start()

    def fermer():
        etat["closing"] = True
        try:
            server.arreter_session()
        except Exception:
            pass
        try:
            pill_win.destroy()
        except Exception:
            pass

    f.events.closing += fermer

    def barre_sombre():
        h = poignee()
        if h:
            for attribut, valeur in ((20, 1), (35, 0x120F1D), (36, 0xE3F0F8)):
                v = ctypes.c_int(valeur)
                dwm.DwmSetWindowAttribute(ctypes.c_void_p(h), attribut, ctypes.byref(v), 4)
        # Ensure hidden pill starts styled as compact tool window (no taskbar button)
        h_p = poignee_pill()
        if h_p:
            sc = _dpi_scale(h_p)
            _apply_pill_style_and_rgn(
                h_p, int(COMPACT_W * sc), int(COMPACT_H * sc), int(COMPACT_R * sc)
            )

    f.events.shown += barre_sombre
    webview.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = True
    webview.start(private_mode=False, storage_path=str(Path(BASE_DIR) / "vault" / "fenetre"))
    etat["closing"] = True
    srv.should_exit = True


if __name__ == "__main__":
    main()
