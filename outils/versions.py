"""Les versions de Braise : une version = un titre, un port et une liste de matières."""
from datetime import date, timedelta


def M(code, pack, name, short, coef, credits, date, heure, accent, rang, boss):
    return dict(code=code, pack=pack, name=name, short=short, coef=coef, credits=credits, exam_date=date, exam_time=heure, accent=accent, dungeon_rank=rang, boss_name=boss)


VERSIONS = {
    # L'examen d'exemple est toujours dans dix jours, pour que le planning ait un sens.
    "DEMO": dict(titre="Braise Démo", niveau="cours d'exemple", identifiant="braise.demo", port=47655, dossier="Braise Démo", modules=[
        # code, fichier dans cours_src, nom, sous-titre, coefficient, crédits, date, horaire, couleur, rang, boss
        M("BIN", "BIN", "Compter en binaire", "Lire, écrire, additionner", 1, 1, (date.today() + timedelta(10)).isoformat(), "14h00 – 15h30", "#38bdf8", "C-RANK", "Gardien du binaire"),
    ]),
}
# Décor de chaque matière : un nom d'image de app/web/decors
DECORS = dict(BIN="ISAT")
