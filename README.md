# Braise

![Écran du jour dans Braise](docs/apercu.webp)

App Windows (10 ou 11, 64 bits) pour réviser le M2 IAA et la première année d'informatique à l'USTO-MB : cours, vrais sujets et exercices corrigés.

- **M2 IAA** : [Braise.zip](https://github.com/leawds/braise/releases/latest/download/Braise.zip) (766 Mo)
- **Première année ingénieur** : [Braise-Inge.zip](https://github.com/leawds/braise/releases/latest/download/Braise-Inge.zip) (130 Mo)
- **Première année licence** : [Braise-L1.zip](https://github.com/leawds/braise/releases/latest/download/Braise-L1.zip) (128 Mo)
- **Site et mise à jour légère du M2** : https://braise-appli.netlify.app

## Installer

1. Clic droit sur le zip, « Extraire tout ».
2. Double-clique sur `Braise.exe` (`Braise Ingé.exe` ou `Braise L1.exe` en première année).
3. Si Windows affiche un avertissement (l'app n'est pas signée) : « Informations complémentaires », puis « Exécuter quand même ».

La progression reste sur le PC, dans `data\vault`.

## Code source

Ce dépôt contient le moteur de Braise : l'app, l'outil qui fabrique une version à partir de fichiers Markdown, et un petit cours d'exemple. Tu peux t'en servir pour créer une version avec **tes** matières.

Les cours, sujets et documents des enseignants présents dans les applications à télécharger **ne sont pas dans ce dépôt** : ils appartiennent à leurs auteurs et ne sont pas couverts par la licence du code.

### Lancer l'exemple

Il faut Windows, Python 3.13 et, pour le contrôle des cours, Node.js.

```powershell
pip install -r requirements.txt
python outils/batir.py
python build/DEMO/lanceur.py
```

`python outils/serveur_test.py` affiche une adresse à ouvrir dans un navigateur : la même app, avec des données de test à part.

### Créer ses propres matières

1. Copie `cours_src/BIN.md` et écris tes leçons, exercices, corrigés et cartes.
2. Déclare la matière dans `outils/versions.py` (nom, date d'examen, coefficient, décor).
3. Lance `python outils/batir.py`, puis `node outils/verifier.mjs` pour contrôler le texte.
4. Pour obtenir un `.exe` : `pip install pyinstaller`, puis `pyinstaller outils/braise.spec`.

Le planning est calculé à partir de la durée des leçons et des dates d'examen.

### Organisation

| Dossier | Contenu |
|---|---|
| `app/moteur` | serveur local FastAPI, base SQLite, répétition espacée, planning, tuteur facultatif |
| `app/web` | interface en JavaScript, sans framework |
| `app/lanceur.py` | fenêtre Windows et pilule flottante |
| `cours_src` | cours d'exemple en Markdown |
| `outils` | fabrication, contrôle, décors |

### Vie privée

Tout reste sur le PC : progression, notes et réglages. Internet sert seulement à la musique et aux vidéos YouTube, et au tuteur si tu ajoutes ta propre clé DeepSeek.

### Contribuer

Les corrections et les idées sont bienvenues dans les *issues* et les *pull requests*. N'envoie pas de sujet ni de cours sans l'accord de son auteur.

## In English

Braise is a local-first study app for Windows. It turns Markdown lessons and exercises into a full revision path: planning based on exam dates, step-by-step lessons, exercises with hints and worked solutions, spaced-repetition cards and focus sessions. This repository holds the engine, the build tool and an original sample course. Teachers' material shipped in the downloadable apps is not included here and is not covered by the licence.

## Licence

Code sous licence [MIT](LICENSE). Les polices Hanken Grotesk et Spectral sont sous licence SIL Open Font (textes dans `app/web/polices`). PyMuPDF, utilisé pour lire les PDF, est sous licence AGPL : tiens-en compte si tu distribues un `.exe`.

La pilule flottante s'inspire de l'app Promethee ; son code est écrit pour Braise.
