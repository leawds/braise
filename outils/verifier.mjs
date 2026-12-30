// node verifier.mjs [VERSION] : contrôle les cours fabriqués (rendu, SVG, longueur, questions)
import fs from "fs"; import path from "path"; import { fileURLToPath, pathToFileURL } from "url";
const R = path.dirname(path.dirname(fileURLToPath(import.meta.url))), V = process.argv[2] || "DEMO", B = path.join(R, "build", V);
const { rendre } = await import(pathToFileURL(path.join(R, "app/web/papier.js")));
const pg = JSON.parse(fs.readFileSync(path.join(B, "programme.json"), "utf8")); let ne = 0;
const err = (x) => { ne++; console.log("ERREUR", x); };
const nets = (t, ou) => {
  t = String(t || ""); const nu = t.replace(/```[\s\S]*?```|`[^`\n]*`/g, "");
  if (/\$|\\[a-z]+\{|<br|<\/?(div|p|b|i)>/.test(nu)) err(`${ou} : LaTeX ou HTML`);
  if (/[\u{1F300}-\u{1FAFF}\u2600-\u26FF]/u.test(t)) err(`${ou} : emoji`);
  if (/—/.test(nu)) err(`${ou} : tiret long`);
  const h = rendre(t), brut = h.replace(/<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<svg[\s\S]*?<\/svg>/g, "").match(/[^<>]{0,30}(\*\*|`|\{\{|!\[)[^<>]{0,30}/);
  if (brut) err(`${ou} : Markdown non rendu « ${brut[0]} »`);
  if (((t.match(/^```/gm) || []).length) % 2) err(`${ou} : bloc de code non fermé`);
  for (const m of t.matchAll(/```svg[^\n]*\n([\s\S]*?)```/g)) { if (!/viewBox=/.test(m[1])) err(`${ou} : SVG sans viewBox`); if (/<script|<foreignObject|<image|on\w+=|#[0-9a-f]{3,8}\b|\n\s*\n/i.test(m[1])) err(`${ou} : SVG interdit`); if ((m[1].match(/<(g|text|svg|tspan)\b[^/>]*>/g) || []).length !== (m[1].match(/<\/(g|text|svg|tspan)>/g) || []).length) err(`${ou} : SVG mal fermé`); }
};
for (const c of Object.keys(pg.modules)) {
  const f = path.join(B, "web/cours", c + ".json"); if (!fs.existsSync(f)) continue;
  const P = JSON.parse(fs.readFileSync(f, "utf8")), K = JSON.parse(fs.readFileSync(path.join(B, "packs", c + ".json"), "utf8")); let mots = 0;
  nets(P.strategie_md, c + " stratégie"); nets(P.examen.format_md, c + " format"); nets(K.exam_strategy.must_know_formulas_md, c + " fiche"); P.regles.forEach((r) => nets(r, c + " règle"));
  for (const [id, l] of Object.entries(P.lecons)) { nets(l.corps, id); const w = l.corps.replace(/```[\s\S]*?```/g, "").split(/\s+/).length; mots += w; if (w < 170) err(`${id} trop courte (${w})`); if (l.questions.length < 3) err(`${id} : ${l.questions.length} questions`); l.questions.forEach((q, i) => { nets(q.q, `${id} q${i + 1}`); nets(q.r, `${id} r${i + 1}`); if (!q.r) err(`${id} r${i + 1} vide`); if (q.choix && (q.choix.length < 3 || !q.choix.some((x) => x.ok))) err(`${id} q${i + 1} QCM`); (q.choix || []).forEach((x) => nets(x.t, `${id} q${i + 1}`)); }); }
  for (const s of P.sujets_plus) for (const x of s.exercises) for (const k of ["prompt_md", "hint_md", "steps_md", "solution_md"]) nets(x[k], `${s.id}:${x.num} ${k}`);
  for (const [i, L] of Object.entries(K.exam_solutions)) for (const x of L) for (const k of ["hint_md", "steps_md", "solution_md"]) nets(x[k], `${i}:${x.num} ${k}`);
  for (const x of pg.examens.filter((e) => e.module === c)) { const t = x.questions.reduce((a, q) => a + q.pts, 0); if (t !== 20) console.log("avis", x.id, "total", t); x.questions.forEach((q) => nets(q.prompt, x.id + ":" + q.num)); }
  K.flashcards.forEach((x) => { nets(x.front, c + " carte"); nets(x.back, c + " carte"); });
  console.log(c, Object.keys(P.lecons).length, "leçons,", mots, "mots");
}
console.log(ne ? ne + " erreur(s)" : "OK"); process.exit(ne ? 1 : 0);
