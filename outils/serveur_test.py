"""python outils/serveur_test.py [VERSION] : ouvre build/<version> dans le navigateur, avec des données de test séparées."""
import json, os, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent
v = (sys.argv[1:] or ["DEMO"])[0]
app = R / "build" / v
os.environ["BRAISE_BASE"] = str(R / "tests" / v)
os.environ["BRAISE_PROGRAMME"] = str(app / "programme.json")
(R / "tests" / v).mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(app)); os.chdir(app)
import uvicorn
from moteur import server
port = json.loads((app / "programme.json").read_text(encoding="utf-8"))["port"] + 100
print(f"http://127.0.0.1:{port}")
uvicorn.run(server.app, host="127.0.0.1", port=port, log_level="warning")
