# pyinstaller outils/braise.spec, avec BRAISE_V=<version>, DEMO par défaut (aucun chemin privé : tout part de build/<version>)
import json, os
from pathlib import Path
from PyInstaller.utils.hooks import collect_all
R = Path(SPECPATH).parent; V = os.environ.get("BRAISE_V", "DEMO"); B = R / "build" / V; NOM = json.loads((B / "programme.json").read_text(encoding="utf-8"))["titre"]
datas = [(str(B / n), n) for n in ("web", "packs", "documents")] + [(str(B / n), ".") for n in ("programme.json", "icone.ico")]
binaries, hidden = [], ["win32gui", "win32process", "win32timezone", "httpx", "psutil", "clr", "PIL.Image", "PIL.ImageOps", "pymupdf"]
for m in ("webview", "uvicorn", "pythonnet", "clr_loader", "pptx"):
    d, b, h = collect_all(m); datas += d; binaries += b; hidden += h
a = Analysis([str(B / "lanceur.py")], pathex=[str(B)], binaries=binaries, datas=datas, hiddenimports=hidden + ["moteur." + f.stem for f in (B / "moteur").glob("*.py")],
    excludes=["tkinter", "matplotlib", "numpy", "scipy", "pandas", "sympy", "PyQt5", "PyQt6", "PySide6", "PySide2", "IPython", "notebook", "torch", "cv2", "pytest", "sklearn"])
exe = EXE(PYZ(a.pure), a.scripts, [], exclude_binaries=True, name=NOM, icon=str(B / "icone.ico"), console=False, upx=False, debug=False)
COLLECT(exe, a.binaries, a.datas, name=NOM, upx=False)
