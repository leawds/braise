"""batir.py [VERSION] [PACK...] : lit cours_src/*.md et fabrique build/<version>/ (app complète, prête à lancer)."""
import json, re, shutil, sys
from datetime import date, timedelta
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8")
R = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(R / "outils"))
from versions import DECORS, VERSIONS
V = (sys.argv[1:] or ["DEMO"])[0]; SEULS = set(sys.argv[2:]); CONF = VERSIONS[V]; B = R / "build" / V
ERR = []
def err(x): ERR.append(x)
NOTE = {"prof": "Corrigé du professeur, remis en forme.", "prof+": "Corrigé du professeur, complété et vérifié pour Braise.", "braise": "Corrigé rédigé pour Braise : ce n’est pas celui du professeur.", "": ""}

def copie_propre(s, d):
    """Copie un document sans ses données cachées (position GPS, téléphone, nom de session)."""
    if d.suffix in (".jpg", ".png"):
        from PIL import Image, ImageOps
        im = Image.open(s); o = im.getexif().get(274, 1)
        if o in (0, 1) and im.format == "JPEG": im.save(d, "JPEG", quality="keep", exif=b"")
        else:
            j = ImageOps.exif_transpose(im); j.info = {}; j = j.copy(); j.info = {}
            j.save(d, quality=92, exif=b"") if d.suffix == ".jpg" else j.save(d)
    elif d.suffix == ".pdf":
        import pymupdf
        x = pymupdf.open(s); n = len(x); i = x.xref_get_key(-1, "Info"); x.update_object(int(i[1].split()[0]), "<<>>") if i[0] == "xref" else None; x.del_xml_metadata(); b = x.tobytes(garbage=3, deflate=True)
        y = pymupdf.open(stream=b)
        if len(y) != n or any(y[i].get_text() != x[i].get_text() for i in range(n)): err(f"{s.name} : copie propre différente"); return
        d.write_bytes(b)
    else: shutil.copy2(s, d)

def lire(pack, code):
    t = (R / "cours_src" / f"{pack}.md").read_text(encoding="utf-8").replace("\r", "")
    t = re.sub(r"^@si (\w+)\n(.*?)^@finsi\n?", lambda m: m[2] if m[1] == V else "", t, flags=re.M | re.S)
    c = code.lower(); P = dict(code=code, etapes=[], lecons={}, sujets_plus=[]); K = dict(axes=[], cartes=[], blancs=[], formules="", pieges=[], docs={}, notions=[])
    # découpe en blocs @…, sans toucher aux @ dans les programmes
    blocs = re.split(r"^@(?=(?:meta|axes|bareme|regles|formules|pieges|docs|etape|lecon|sujet|exo|cartes)\b)", t, flags=re.M)[1:]
    ex_par_lecon, sujet = {}, None; lecon_etape = {}
    for b in blocs:
        tete, _, corps = b.partition("\n"); mot, _, reste = tete.partition(" "); A = [x.strip() for x in reste.split("|")]; corps = corps.strip("\n")
        L = [x for x in corps.split("\n") if x.strip()]
        if mot == "meta":
            champs = re.split(r"^(cible|examen|fiabilite|strategie):", corps, flags=re.M)[1:]
            m = {champs[i]: champs[i + 1].strip() for i in range(0, len(champs), 2)}
            P.update(cible=int(m["cible"]), strategie_md=m["strategie"]); P["examen"] = dict(format_md=m["examen"], fiabilite=m["fiabilite"], bareme=[])
        elif mot == "axes":
            for i, l in enumerate(L):
                s, lab, w = [x.strip() for x in l.split("|")]; K["axes"].append(dict(id=f"ax{i+1}", short=s, label=lab, weight=float(w)))
        elif mot == "bareme":
            for l in L:
                p, n, e, q = [x.strip() for x in l.split("|")]; P["examen"]["bareme"].append(dict(partie=p, points=float(n), etapes=[f"{c}_{x.strip()}" for x in e.split(",") if x.strip()], tombe=q))
        elif mot == "regles": P["regles"] = [l[2:] for l in L]
        elif mot == "pieges": K["pieges"] = [l[2:] for l in L]
        elif mot == "formules": K["formules"] = corps
        elif mot == "docs":
            for l in L:
                n, f = [x.strip() for x in l.split("|")]; K["docs"][n] = f
        elif mot == "cartes":
            for l in L:
                x = [y.strip() for y in l.split(" | ")]
                if len(x) != 3: err(f"{pack} carte : {l[:60]}"); continue
                K["cartes"].append(dict(axis=x[0], front=x[1].replace("\\n", "\n"), back=x[2].replace("\\n", "\n")))
        elif mot == "etape":
            i, titre, pts, prio, but = A; P["etapes"].append(dict(id=f"{c}_{i}", titre=titre, but=but, points=float(pts), priorite=prio, seance=[]))
        elif mot == "lecon":
            i, titre, mn, obj = A; lid = f"{c}_{i}"; src = []
            while corps.startswith("src:"):
                l, _, corps = corps.partition("\n"); q = [x.strip() for x in l[4:].split("|")]; src.append(dict(fichier=q[0], **({"page": int(q[1])} if len(q) > 1 and q[1] else {})))
            corps, _, qs = corps.partition("\n=== QUESTIONS")
            Q = []
            for bq in re.split(r"^\? ", qs, flags=re.M)[1:]:
                q, *r = bq.split("\n"); ch = [dict(t=x[6:].strip(), ok=x[3] == "x") for x in r if re.match(r"- \[[ x]\] ", x)]
                Q.append(dict(q=q.strip(), **({"choix": ch} if ch else {}), r="\n".join(x for x in r if not re.match(r"- \[[ x]\] ", x)).strip()))
            for s in src:
                if s["fichier"] not in K["docs"]: err(f"{lid} : source inconnue {s['fichier']}")
            P["lecons"][lid] = dict(titre=titre, objectif=obj, minutes=int(mn), sources=src, videos=[], corps=corps.strip(), questions=Q)
            e = P["etapes"][-1]; e["seance"].append(dict(type="lecon", id=lid)); lecon_etape[lid] = e
            K["notions"].append([code, lid, titre, "CORE" if e["priorite"] == "essentiel" else "HIGH", obj])
        elif mot == "sujet":
            i, titre, typ, orig, duree, doc, corr = A[:7]; opts = A[7] if len(A) > 7 else ""
            if doc and doc not in K["docs"]: err(f"{i} : document inconnu {doc}")
            sujet = dict(id=f"{c}_{'blanc' if 'blanc' in opts else 'plus'}_{i}", title=f"{titre}, {orig}", type=typ, type_label=typ, source_doc=doc, duration_min=int(duree), brief_md=corps, exercises=[], _corr=corr)
            (K["blancs"] if "blanc" in opts else P["sujets_plus"]).append(sujet)
        elif mot == "exo":
            n, titre, pts, mn, lec, ax = A; P_ = re.split(r"^--- (aide|etapes|solution|pieges)\s*$", corps, flags=re.M)
            d = {P_[i]: P_[i + 1].strip() for i in range(1, len(P_), 2)}
            for k in ("aide", "solution"):
                if not d.get(k): err(f"{sujet['id']}:{n} : {k} vide")
            x = dict(num=int(n), title=titre, pts=float(pts), axes=[a.strip() for a in ax.split(",")], prompt_md=P_[0].strip(), hint_md=d.get("aide", ""), steps_md=d.get("etapes", ""), solution_md=d.get("solution", "") + (f"\n\n> {NOTE[sujet['_corr']]}" if NOTE[sujet["_corr"]] else ""), traps=[l[2:] for l in d.get("pieges", "").split("\n") if l.startswith("- ")])
            sujet["exercises"].append(x)
            if "_blanc_" not in sujet["id"]:
                ex_par_lecon.setdefault(f"{c}_{lec}", []).append(dict(type="exercice", sujet=sujet["id"], num=int(n), lecon=f"{c}_{lec}", minutes=int(mn)))
    for lid, xs in ex_par_lecon.items():
        if lid not in lecon_etape: err(f"leçon inconnue {lid} (exercice)"); continue
        s = lecon_etape[lid]["seance"]; k = next(i for i, y in enumerate(s) if y.get("id") == lid) + 1; s[k:k] = xs
    for s in P["sujets_plus"] + K["blancs"]: s.pop("_corr")
    P["chapitres"] = [dict(titre=e["titre"], lecons=[x["id"] for x in e["seance"] if x["type"] == "lecon"]) for e in P["etapes"] if any(x["type"] == "lecon" for x in e["seance"])]
    return P, K

def doc_source(f):
    p = R / "sources" / f
    if not p.exists(): err(f"document absent : {f}")
    return p

def planning(mods, P):
    """Chaque créneau va à la matière la plus pressée : temps qu'il lui reste à étudier rapporté au temps disponible avant l'examen."""
    d0 = CONF.get("debut") or date.today(); fin = max(date.fromisoformat(m["exam_date"]) for m in mods); ex = {m["exam_date"]: m for m in mods}
    file = {}
    for m in mods:
        c = m["code"]
        if c in P: file[c] = [(e, k, x["minutes"] if x["type"] == "exercice" else P[c]["lecons"][x["id"]]["minutes"]) for e in P[c]["etapes"] for k, x in enumerate(e["seance"])]
    for c in file: file[c].sort(key=lambda y: y[0]["priorite"] == "bonus")  # les bonus en dernier : ce sont eux qui sautent si le temps manque
    J, d = [], d0
    while d <= fin:
        iso = d.isoformat(); m = ex.get(iso)
        if m is None: S = [["9h – 12h30", 210], ["14h30 – 18h", 210], ["20h30 – 22h30", 120]]
        elif m["exam_time"].startswith("08"): S = [["8h – 9h30", "ex"], ["14h30 – 18h", 210], ["20h30 – 22h30", 120]]
        elif m["exam_time"].startswith("10"): S = [["10h – 11h30", "ex"], ["14h30 – 18h", 210], ["20h30 – 22h30", 120]]
        else: S = [["9h – 12h", 180], ["14h – 15h30", "ex"], ["20h30 – 22h30", 120]]
        J.append(dict(d=iso, m=m, s=S)); d += timedelta(1)
    date_ex = {m["code"]: m["exam_date"] for m in mods}
    veille = {}  # (jour, créneau) -> matière à relire juste avant l'examen
    for c, de in date_ex.items():
        i = next(k for k, j in enumerate(J) if j["d"] == de); t = next(k for k, s in enumerate(J[i]["s"]) if s[1] == "ex")
        if t > 0: veille[(i, 0)] = c
        elif i > 0: veille[(i - 1, 2)] = c
    def dispo(c, i, k): return sum(s[1] for a in range(i, len(J)) if J[a]["d"] <= date_ex[c] for b, s in enumerate(J[a]["s"]) if s[1] != "ex" and (a > i or b >= k) and (J[a]["d"] < date_ex[c] or b == 0) and veille.get((a, b), c) == c) or 1
    plan = []
    for i, j in enumerate(J):
        sl, du_jour = [], []
        for k, (h, mn) in enumerate(j["s"]):
            if mn == "ex": sl.append(dict(h=h, exam=j["m"]["code"])); continue
            c = veille.get((i, k))
            if c is None:
                cand = [x for x in file if file[x] and (date_ex[x] > j["d"])]
                c = max(cand, key=lambda x: sum(y[2] for y in file[x]) / dispo(x, i, k) * (0.75 if du_jour.count(x) else 1), default=None)
            else:
                if c not in P: sl.append(dict(h=h, libre="Relecture libre")); continue
                E = P[c]["etapes"]; o = [f"Relire la fiche de synthèse {c}", "Refaire deux exercices orange ou rouges sans regarder le corrigé", "Revoir les cartes à échéance"]
                reste = [f"Finir l’étape {e['titre']}" for e in E if any(y[0] is e for y in file[c])][:1]
                sl.append(dict(h=h, m=c, t="Dernière révision", min=mn, o=reste + o, chrono=50)); continue
            if c is None: sl.append(dict(h=h, libre="Temps libre")); continue
            du_jour.append(c); q = file[c]; n, pris = 0, []
            while q and (n == 0 or n + q[0][2] <= mn * 0.9): pris.append(q.pop(0)); n += pris[-1][2]
            o, g = [], []
            for e in dict.fromkeys(id(y[0]) for y in pris):
                ys = [y for y in pris if id(y[0]) == e]; et = ys[0][0]; a, b = ys[0][1], ys[-1][1]; num = [z["id"] for z in P[c]["etapes"]].index(et["id"]) + 1
                nl = sum(et["seance"][y[1]]["type"] == "lecon" for y in ys); nx = len(ys) - nl
                quoi = " et ".join(filter(None, [f"{nl} leçon{'s' * (nl > 1)}" if nl else "", f"{nx} exercice{'s' * (nx > 1)}" if nx else ""]))
                o.append(f"Étape {num}, {et['titre']} : {quoi}"); g.append(dict(m=c, l=[[et["id"], a, b]]))
            t = pris[0][0]["titre"]; sl.append(dict(h=h, m=c, t=t, min=mn, o=o, g=g, chrono=50))
        noms = list(dict.fromkeys(x["m"] for x in sl if x.get("m"))); m = j["m"]
        plan.append(dict(d=j["d"], p=1 if j["d"] < mods[0]["exam_date"] else 2 if j["d"] < mods[min(3, len(mods) - 1)]["exam_date"] else 3, but=(f"Examen {m['code']}. " if m else "") + (f"Au travail : {', '.join(noms)}." if noms else "Repos."), s=sl))
    reste = {c: sum(y[2] for y in q) for c, q in file.items() if q}
    print("planning :", len(plan), "jours,", "non casé (min) :", reste or "rien")
    noms = {m["code"]: m["name"] for m in mods}
    txt = "" if sum(reste.values()) < 60 else "Le temps avant les examens ne suffit pas pour tout caser. Il reste à placer toi-même : " + ", ".join(noms[c] + f" ({r/60:.1f} h)".replace(".", ",") for c, r in reste.items() if r >= 60) + ". Ce sont les dernières étapes de chaque matière."
    return plan, txt

def main():
    (B / "web").mkdir(parents=True, exist_ok=True)
    for n in ("moteur", "web", "lanceur.py", "icone.ico"):
        s = R / "app" / n
        if s.is_dir(): shutil.copytree(s, B / n, dirs_exist_ok=True, ignore=shutil.ignore_patterns("__pycache__", "decors", "cours"))
        else: shutil.copy2(s, B / n)
    for n in ("web/cours", "packs", "documents", "web/decors"): shutil.rmtree(B / n, ignore_errors=True); (B / n).mkdir(parents=True)
    (B / "web/cours/img").mkdir()
    MODS, NOT, EXA, PP = {}, [], [], {}
    for m0 in CONF["modules"]:
        m = dict(m0); pack = m.pop("pack"); code = m["code"]
        for suf in ("", "_s", "_z"): shutil.copy2(R / f"app/web/decors/{DECORS[pack]}{suf}.webp", B / f"web/decors/{code}{suf}.webp")
        m.update(target_hours=6, exam_format="", battle_plan=[], high_yield_traps=[]); MODS[code] = m
        if not (R / "cours_src" / f"{pack}.md").exists() or (SEULS and pack not in SEULS): print("pas de cours pour", code); continue
        P, K = lire(pack, code); PP[code] = P
        mn = sum(x["minutes"] if x["type"] == "exercice" else P["lecons"][x["id"]]["minutes"] for e in P["etapes"] for x in e["seance"])
        m.update(target_hours=round(mn / 60, 1), exam_format=P["examen"]["format_md"], battle_plan=[e["titre"] for e in P["etapes"]], high_yield_traps=K["pieges"]); NOT += K["notions"]
        for s in K["blancs"]:
            EXA.append(dict(id=s["id"], module=code, title=s["title"], source=s["source_doc"], duration_min=s["duration_min"], difficulty="Examen", questions=[dict(num=x["num"], pts=x["pts"], prompt=f"{x['title']} : {x['prompt_md']}") for x in s["exercises"]]))
        pk = dict(module_code=code, version=1, exam_strategy=dict(overview="", must_know_formulas_md=K["formules"], top_traps=K["pieges"]), fifa_axes=K["axes"], study_roadmap=[], scenarios=[], exam_solutions={s["id"]: [{k: x[k] for k in ("num", "hint_md", "steps_md", "solution_md")} for x in s["exercises"]] for s in K["blancs"]}, flashcards=K["cartes"])
        (B / f"packs/{code}.json").write_text(json.dumps(pk, ensure_ascii=False), encoding="utf-8")
        (B / f"web/cours/{code}.json").write_text(json.dumps(P, ensure_ascii=False), encoding="utf-8")
        utiles = {s["fichier"] for l in P["lecons"].values() for s in l["sources"]} | {s["source_doc"] for s in P["sujets_plus"] + K["blancs"]}
        for n, f in K["docs"].items():
            if n in utiles or True:
                s = doc_source(f)
                if s.exists() and s.suffix.lower() in (".pdf", ".pptx", ".jpg", ".png"): (B / f"documents/{code}").mkdir(exist_ok=True); copie_propre(s, B / f"documents/{code}/{n}{s.suffix.lower()}")
        for im in set(re.findall(r"!\[[^\]]*\]\(([\w.-]+)\)", json.dumps(P, ensure_ascii=False) + json.dumps(K, ensure_ascii=False))):
            s = R / "cours_src/img" / im
            if s.exists(): shutil.copy2(s, B / "web/cours/img" / im)
            else: err(f"{code} : image absente {im}")
        pts = sum(e["points"] for e in P["etapes"]); vrais = sum(s["type"] == "annale" for s in P["sujets_plus"] + K["blancs"])
        if abs(pts - 20) > .01: err(f"{code} : points des étapes {pts}")
        if len(K["axes"]) != 6: err(f"{code} : {len(K['axes'])} axes")
        axes = {a["id"] for a in K["axes"]}
        for s in P["sujets_plus"] + K["blancs"]:
            for x in s["exercises"]:
                if set(x["axes"]) - axes: err(f"{s['id']}:{x['num']} axes {x['axes']}")
        for x in K["cartes"]:
            if x["axis"] not in axes: err(f"carte axe {x['axis']}")
        print(f"{code}: {len(P['etapes'])} étapes, {len(P['lecons'])} leçons, {sum(len(s['exercises']) for s in P['sujets_plus'])} exos ({len(P['sujets_plus'])} sujets, {vrais} vrais), {len(K['blancs'])} blancs, {len(K['cartes'])} cartes, {mn/60:.1f} h")
    mods = sorted(MODS.values(), key=lambda m: m["exam_date"])
    PLAN = planning(mods, PP)
    pg = dict(version=V, titre=CONF["titre"], niveau=CONF["niveau"], identifiant=CONF["identifiant"], port=CONF["port"], dossier=CONF["dossier"], modules={m["code"]: m for m in mods}, notions=NOT, examens=EXA, plan=PLAN[0], intro_plan=PLAN[1], phases={"1": "Phase 1 : tout voir une fois", "2": "Phase 2 : les premiers examens", "3": "Phase 3 : la dernière ligne"})
    (B / "programme.json").write_text(json.dumps(pg, ensure_ascii=False), encoding="utf-8")
    for x in ERR: print("ERREUR", x)
    sys.exit(bool(ERR))
main()
