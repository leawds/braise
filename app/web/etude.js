/* Centre d'études : accueil des matières, parcours d'une matière, labo (cours, sujet, copie, corrigé, questions). */
import { rendre as composer, phrase, refaire, versCopie, versTexte, separe, assemble } from "./papier.js?v=5";

const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const TYPES = { cours: "Cours", cours_drill: "Cours", td: "TD", tp: "TP", annale: "Annale", entrainement: "Entraînement", exam_blanc: "Examen" };
const doux = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
const nb = (n) => String(Math.round(n * 100) / 100).replace(".", ",");

const rendre = (t) => composer(String(t || "").split(/(```[\s\S]*?```|`[^`]*`)/).map((x, k) => (k % 2 ? x : x.replace(/scénario(s?) (?=\d)/g, "sujet$1 ").replace(/(\p{L})'(?=\p{L})/gu, "$1’"))).join(""));
let X; // outils prêtés par app.js : api, esc, B(), fiche(), mod(), lire, info, garde…
export const brancher = (x) => { X = x; };

const ICO = {
  retour: "M15 5l-7 7 7 7", plein: "M9 4.5H4.5V9M15 4.5h4.5V9M9 19.5H4.5V15M15 19.5h4.5V15", suite: "M9 5l7 7-7 7", fermer: "M6 6l12 12M18 6L6 18",
  horloge: "M12 7v5l3.5 2M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z", nuit: "M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z",
  imprimer: "M7 8V4h10v4M7 17H4.5v-7.5h15V17H17M7 14h10v6H7z", doc: "M7 3.5h7l4 4v13H7zM14 3.5v4h4", bulle: "M4.5 5.5h15v10.5h-8l-4 3.5V16h-3z",
  crayon: "M4.5 19.5l1-4L16 5l3 3L8.5 18.5zM13.5 7.5l3 3", gomme: "M9 19h10M5 14.5L13.5 6l5 5-8 8H8z", annuler: "M8 5L4 9l4 4M4 9h9.5a5.5 5.5 0 0 1 0 11H9",
  livre: "M12 6.5C10 5 7.5 4.5 4.5 4.5v13.5c3 0 5.5.5 7.5 2 2-1.5 4.5-2 7.5-2V4.5c-3 0-5.5.5-7.5 2zM12 6.5V20", cible: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z", lire: "M8 5.5v13l10.5-6.5z", ok: "M5 12.5l4.5 4.5L19 7.5", plier: "M6 9.5l6 6 6-6",
  liste: "M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01", tableau: "M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14",
};
export const ico = (n, t = 20) => `<svg class="ico" width="${t}" height="${t}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO[n]}"/></svg>`;

/* ---------- Avancement ---------- */
const cle = (sc, ex) => `${sc.id}:${ex.num}`;
const suivi = (sc, ex) => sc.examen ? carnetExamen(sc).n[ex.num] !== undefined ? { self_score: carnetExamen(sc).n[ex.num], user_answer: carnetExamen(sc).r[ex.num] || "" } : { self_score: null, user_answer: carnetExamen(sc).r[ex.num] || "" }
  : X.fiche().scenario_progress[cle(sc, ex)] || { self_score: null, user_answer: "" };
const fait = (sc, ex) => suivi(sc, ex).self_score != null;
const etat = (sc, ex) => { const s = suivi(sc, ex), v = s.self_score; return v == null ? (separe(s.user_answer).texte.trim() || separe(s.user_answer).encre.length ? "encours" : "") : v >= 80 ? "acquis" : v >= 50 ? "moyen" : "revoir"; };
const ETATS = { "": "pas commencé", encours: "commencé", acquis: "acquis", moyen: "à consolider", revoir: "à revoir" };
const total = (sc) => sc.exercises.reduce((t, e) => t + e.pts, 0);
const points = (sc) => sc.exercises.reduce((t, e) => t + (fait(sc, e) ? (e.pts * suivi(sc, e).self_score) / 100 : 0), 0);
/* Pas de « : » seul en début de ligne */
const insec = (t) => String(t).replace(/ ([:;?!»])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/(\p{L})'(?=\p{L})/gu, "$1’");
/* Les titres des sujets commencent parfois par « Drill cours : » */
const net = (t) => X.cap(insec(String(t).replace(/^Drill (?:de )?(?:cours|calcul)?\s*:?\s*/i, "")));
const scenarios = () => [...(X.fiche().pack?.scenarios || []), ...(cours()?.sujets_plus || [])];
const etapes = () => (X.fiche().pack?.study_roadmap || []).map((st) => ({ ...st, sc: (st.linked_scenarios || []).map((id) => scenarios().find((s) => s.id === id)).filter(Boolean) }));
const finie = (st) => !!X.fiche().roadmap_progress[st.step_id];

function prochain() {
  for (const st of etapes()) {
    if (finie(st)) continue;
    for (const sc of st.sc) { const i = sc.exercises.findIndex((e) => !fait(sc, e)); if (i >= 0) return { st, sc, i }; }
  }
  for (const sc of scenarios()) { const i = sc.exercises.findIndex((e) => !fait(sc, e)); if (i >= 0) return { sc, i }; }
  return null;
}

/* ---------- Parcours : cours/<CODE>.json, écrit pour chaque matière ---------- */
const COURS = {};
export async function chargerParcours(c) {
  if (c in COURS) return COURS[c];
  try { const r = await fetch(`cours/${c}.json`, { cache: "no-cache" }); COURS[c] = r.ok ? await r.json() : null; const P = COURS[c]; if (P) for (const x of [...P.etapes, ...Object.values(P.lecons)]) x.titre = insec(x.titre); } catch { COURS[c] = null; }
  return COURS[c];
}
const cours = (c = X.mod()) => COURS[c] || null;
const PRIO = { essentiel: "Essentiel", important: "Important", bonus: "Bonus" };
const duree = (m) => { if (m < 60) return `${Math.round(m)} min`; m = Math.round(m / 5) * 5; return `${Math.floor(m / 60)} h${m % 60 ? " " + String(m % 60).padStart(2, "0") : ""}`; };
/* Les éléments d'une étape, dans l'ordre où on les travaille */
function seance(et, F = X.fiche(), P = cours(F.module?.code)) {
  const S = [...(F.pack?.scenarios || []), ...(P.sujets_plus || [])], sp = F.scenario_progress;
  const it = et.seance.map((x) => {
    if (x.type === "lecon") { const l = P.lecons[x.id], q = l.questions.map((_, k) => sp[`lecon_${x.id}:${k + 1}`]?.self_score); return { ...x, l, titre: l.titre, minutes: l.minutes, fait: !!F.roadmap_progress[x.id], q, val: q.reduce((a, b) => a + (b || 0), 0) / q.length }; }
    const sc = S.find((s) => s.id === x.sujet), i = sc?.exercises.findIndex((e) => e.num === x.num) ?? -1;
    if (i < 0) return null;
    const v = sp[`${x.sujet}:${x.num}`]?.self_score;
    return { ...x, sc, i, titre: net(sc.exercises[i].title), fait: v != null, val: v || 0 };
  }).filter(Boolean);
  const c = sp[`controle_${et.id}:1`]?.self_score;
  return [...it, { type: "controle", titre: "Contrôle de l’étape", minutes: 10, fait: c != null, val: c || 0 }];
}
/* Ce que l'on sait vraiment faire : surtout les exercices, un peu les questions de cours */
const maitrise = (it) => { let a = 0, b = 0; for (const x of it) { const p = x.type === "exercice" ? 3 : 1; a += x.val * p; b += 100 * p; } return b ? a / b : 0; };
function bilanModule(F, P) {
  const E = P.etapes.map((et) => { const it = seance(et, F, P); return { et, it, m: maitrise(it), n: it.filter((x) => x.fait).length, fini: it.every((x) => x.fait) }; });
  let suite = null;
  for (const e of E) { const k = e.it.findIndex((x) => !x.fait); if (k >= 0) { suite = { e, k }; break; } }
  return { E, suite, note: E.reduce((t, e) => t + e.et.points * e.m, 0), n: E.reduce((t, e) => t + e.n, 0), total: E.reduce((t, e) => t + e.it.length, 0), reste: E.reduce((t, e) => t + e.it.filter((x) => !x.fait).reduce((u, x) => u + (x.minutes || 0), 0), 0) };
}

/* ---------- Examens de la base, présentés comme les autres sujets ---------- */
const cEx = (x) => "ex:" + x.id;
function carnetExamen(sc) { const s = X.garde(cEx(sc.examen)) || {}; return { debut: s.debut || Date.now(), r: s.r || {}, n: s.n || {} }; }
const parties = (t) => (/\(a\) [\s\S]*\(b\) /.test(t) ? t.replace(/\s*\(([a-h])\) /g, "\n\n($1) ").trim() : t);
const sujetExamen = (x) => ({
  id: "exam_" + x.id, examen: x, title: x.title, type: "exam_blanc", duration_min: x.duration_min, source_doc: x.source || "",
  exercises: x.questions.map((q) => {
    const m = q.prompt.match(/^([^:.?]{4,60}?)\s*:\s+([\s\S]+)$/);
    return { num: q.num, pts: q.pts, axes: [], title: m ? m[1] : `Question ${q.num}`, prompt_md: parties(m ? m[2] : q.prompt), hint_md: q.hint_md, steps_md: q.steps_md, solution_md: q.solution_md, traps: [] };
  }),
});

/* ================= 1. Accueil : les matières ================= */
export function vueCentre() {
  const L = X.exams(), der = X.garde("etude:dernier"), proche = L.find((m) => X.ecart(m.exam_date) >= 0) || L[0];
  const c = der && (der.e || der.s) ? der : null;
  $("#vue").innerHTML = `<div class="page centre">
    <div class="ce-tete">
      <div><h2>Centre d’études</h2><p class="doux">Pour chaque matière : le cours, les exercices qui vont avec, puis un contrôle.</p></div>
      ${c ? `<button class="reprendre" data-reprise='${X.esc(JSON.stringify(c))}'><span>Reprendre</span><strong>${X.esc(c.t)}</strong><span>${X.esc(X.nom(c.m))}</span></button>`
          : `<button class="reprendre" data-mod-sc="${proche.code}"><span>Commencer</span><strong>${X.esc(X.nom(proche.code))}</strong><span>Premier examen, ${X.long(proche.exam_date)}</span></button>`}
    </div>
    <ul class="ce-liste">${L.map((m) => {
      const e = X.ecart(m.exam_date);
      return `<li><button data-mod-sc="${m.code}" class="${e < 0 ? "passe" : ""}">
        <span class="im" style="background-image:url(decors/${m.code}_s.webp)"></span>
        <span class="nm"><strong>${X.esc(X.nom(m.code))}</strong><span class="doux">${m.code}, coefficient ${m.coef}</span></span>
        <span class="av" data-av="${m.code}"><span class="doux num">&nbsp;</span><span class="fil"><i style="width:0"></i></span></span>
        <span class="dt"><strong class="num">${e > 1 ? `${e} jours` : e === 1 ? "Demain" : e === 0 ? "Aujourd’hui" : "Passé"}</strong><span class="doux">${X.long(m.exam_date)}</span></span>
      </button></li>`;
    }).join("")}</ul>
  </div>`;
  for (const m of L) Promise.all([X.api("modules/" + m.code), chargerParcours(m.code)]).then(([F, P]) => {
    const z = $(`[data-av="${m.code}"]`); if (!z || !P) return;
    const b = bilanModule(F, P);
    z.firstChild.textContent = b.n ? `${nb(Math.round(b.note * 2) / 2)} points acquis sur 20` : `${b.E.length} étapes, ${duree(b.reste)}`;
    $(".fil i", z).style.width = b.note * 5 + "%";
  }).catch(() => {});
}

/* ================= 2. Chemin d'une matière ================= */
const LIGNE = { lecon: ["livre", "Cours"], exercice: ["crayon", "Exercice"], controle: ["cible", "Contrôle"] };
/* L'étape « vrais sujets » (…_e0) n'a pas de numéro : les autres gardent le leur */
const e0 = (e) => !!e?.id?.endsWith("_e0");
const rang = (P, e) => P.etapes.findIndex((x) => x.id === e.id) + (e0(P.etapes[0]) ? 0 : 1);
const nomEtape = (P, e) => (e0(e) ? "les vrais sujets" : `étape ${rang(P, e)}`);
const vrai = (x) => x.type === "exercice" && x.sc.type === "annale";
const etiq = (x) => (x.type !== "exercice" ? LIGNE[x.type][1] : vrai(x) ? (/^Vrai/.test(x.sc.title) ? net(x.sc.title) : `Vrai sujet, ${net(x.sc.title)}`) : `${LIGNE.exercice[1]}, ${net(x.sc.title)}`);
const etatIt = (x) => (x.type === "lecon" ? (x.fait ? (x.q.some((v) => v != null && v < 50) ? "moyen" : "acquis") : x.q.some((v) => v != null) ? "encours" : "") : !x.fait ? "" : x.val >= 80 ? "acquis" : x.val >= 50 ? "moyen" : "revoir");
const DIT = { "": "à faire", encours: "commencé", acquis: "acquis", moyen: "à consolider", revoir: "à revoir" };
function vueParcours(boite, P) {
  const F = X.fiche(), b = bilanModule(F, P);
  boite.innerHTML = `<ol class="chemin parcours">
    <li class="etape depart"><span class="braise"><span>${ico("cible", 20)}</span></span><div class="pc-corps"><button class="pc-tete" data-ong="examen"><span><h3>Comment avoir ${P.cible} sur 20</h3><span class="doux">Ce qui tombe, combien de points, dans quel ordre répondre. À lire en premier.</span></span>${ico("suite", 22)}</button></div></li>
    ${b.E.map(({ et, it, n, m, fini }, k) => {
      const ici = b.suite?.e.et.id === et.id, mn = it.reduce((t, x) => t + (x.minutes || 0), 0);
      return `<li class="etape ${fini ? "finie" : ""} ${ici ? "ici" : ""}">
        <span class="braise"><span class="num">${fini ? ico("ok", 20) : e0(et) ? ico("crayon", 20) : rang(P, et)}</span></span>
        <details class="pc-corps" ${ici ? "open" : ""}><summary class="pc-tete"><span><h3>${X.esc(et.titre)}</h3><span class="doux num">${nb(et.points)} point${et.points >= 2 ? "s" : ""} à l’examen, ${duree(mn)}${n ? `, ${n} sur ${it.length} faits` : ""}</span></span>${et.priorite === "essentiel" ? "" : `<span class="prio">${PRIO[et.priorite]}</span>`}${ico("plier", 22)}</summary>
          <p class="pc-but">${X.esc(et.but)}</p>
          <ul class="pc-liste">${it.map((x, j) => { const s = etatIt(x), suiv = ici && b.suite.k === j; return `<li><button data-l="seance" data-e="${et.id}" data-k="${j}" class="pc-l ${x.type} ${suiv ? "suivant" : ""}">${ico(LIGNE[x.type][0], 20)}<span class="pc-t"><strong>${X.esc(x.titre)}</strong><span class="doux ${vrai(x) ? "vrai" : ""}">${X.esc(etiq(x))}${x.type === "lecon" && x.l.videos?.length ? `, avec ${x.l.videos.length > 1 ? x.l.videos.length + " vidéos" : "une vidéo"}` : ""}</span></span><span class="doux num">${x.minutes ? x.minutes + " min" : ""}</span><i class="pt-etat ${s}" title="${X.cap(DIT[s])}"></i></button></li>`; }).join("")}</ul>
        </details></li>`;
    }).join("")}
    ${F.exams.map((x) => `<li class="etape ${x.best_score != null ? "finie" : ""}"><span class="braise"><span>${ico("crayon", 18)}</span></span><div class="pc-corps"><button class="pc-tete" data-ex="${x.id}"><span><h3>${X.esc(x.title)}</h3><span class="doux num">Examen blanc, ${x.duration_min} minutes sans le cours${x.best_score == null ? "" : `. Meilleure note : ${nb(x.best_score)} sur 20`}</span></span>${ico("suite", 22)}</button></div></li>`).join("")}
    <li class="etape arrivee"><span class="braise"><span>${ico("horloge", 18)}</span></span><div class="pc-corps"><div class="pc-tete"><span><h3>${X.cap(X.long(F.module.exam_date))}, ${F.module.exam_time.split(" ")[0]}</h3><span class="doux">L’examen.</span></span></div></div></li>
  </ol>`;
}
/* L'examen : barème, stratégie, règles du jour J */
export function vueExamen(boite) {
  const P = cours(), et = (id) => { const e = P.etapes.find((x) => x.id === id); return !e ? "" : e0(e) ? "Vrais sujets" : String(rang(P, e)); };
  boite.innerHTML = `<div class="fiche-outils"><button class="b pt" data-l="imprimer">${ico("imprimer", 17)} Imprimer</button></div>
    <article class="feuille fiche strategie ${prefs().nuit ? "nuit" : ""}">
      <header class="f-tete"><span>${X.esc(X.nom(X.mod()))}</span><span>Objectif ${P.cible} sur 20</span></header>
      <h2>L’examen et comment le réussir</h2>
      <div class="doc intro">${rendre(P.examen.format_md)}<p class="note">${X.esc(P.examen.fiabilite)}</p></div>
      <figure class="tab"><table class="livre bareme"><thead><tr><th>Ce qui tombe</th><th class="n">Points</th><th>Ce qu’on demande</th><th>Étapes</th></tr></thead><tbody>${P.examen.bareme.map((b) => `<tr><td><strong>${X.esc(b.partie)}</strong></td><td class="n">${nb(b.points)}</td><td>${X.esc(Array.isArray(b.tombe) ? b.tombe.join(", ") : b.tombe || "")}</td><td>${(b.etapes || []).map((i) => et(i) || "").filter(Boolean).join(", ")}</td></tr>`).join("")}</tbody></table></figure>
      <div class="doc">${rendre(P.strategie_md)}</div>
      ${P.regles?.length ? `<section class="regles"><h4>Le jour de l’examen</h4><ol>${P.regles.map((t) => `<li>${rendre(String(t)).replace(/^<p>|<\/p>$/g, "")}</li>`).join("")}</ol></section>` : ""}
    </article>`;
}

export function vueChemin(boite) {
  const PC = cours(); if (PC) return vueParcours(boite, PC);
  const F = X.fiche(), E = etapes(), P = prochain();
  if (!scenarios().length) { boite.innerHTML = `<div class="vide"><h3>Pas encore d’exercices pour cette matière</h3><p class="doux">Le fichier ${X.mod()}.json est absent ou illisible. Dépose-le dans le dossier des exercices, puis recharge.</p><div class="rang"><button class="b p" data-a="reloadpacks">Recharger</button><button class="b" data-a="openscendir">Ouvrir le dossier</button></div></div>`; return; }
  const doc = (d) => { const f = X.trouverDoc(d), pg = X.pageDoc(d); return f ? `<li><button data-doc="${f.id}"${pg ? ` data-page="${pg}"` : ""}>${ico("doc", 17)}<span>${X.esc(d.split("/").pop())}</span></button></li>` : `<li class="sans">${ico("doc", 17)}<span>${X.esc(d.split("/").pop())}</span></li>`; };
  boite.innerHTML = `<ol class="chemin">${E.map((st, k) => {
    const f = finie(st), ici = P?.st?.step_id === st.step_id;
    return `<li class="etape ${f ? "finie" : ""} ${ici ? "ici" : ""}">
      <label class="braise" title="${f ? "Étape terminée" : "Marquer comme terminée"}"><input type="checkbox" data-rm="${X.esc(st.step_id)}" ${f ? "checked" : ""} aria-label="${X.esc(st.title)}, terminée"><span class="num">${k + 1}</span></label>
      <div class="et-corps">
        <div class="et-info">
          <h3>${X.esc(st.title.replace(/^Étape\s*\d+\s*:\s*/, ""))}</h3>
          <p class="doux">${st.duration_min} minutes${ici ? ". Tu en es ici." : ""}</p>
          ${st.key_takeaways?.length ? `<ul class="retenir">${st.key_takeaways.map((t) => `<li>${X.esc(t).replace(/\^(?:\(([^)]+)\)|([\w−-]+))/g, "<sup>$1$2</sup>")}</li>`).join("")}</ul>` : ""}
          ${st.docs?.length ? `<ul class="lire">${st.docs.map(doc).join("")}</ul>` : ""}
        </div>
        <div class="et-sujets">${st.sc.map((sc) => {
          const n = sc.exercises.filter((e) => fait(sc, e)).length, tout = n === sc.exercises.length;
          return `<button class="sujet-l ${P?.sc.id === sc.id ? "suivant" : ""}" data-scen="${X.esc(sc.id)}">
            <span class="ty">Sujet ${scenarios().indexOf(sc) + 1}, ${(TYPES[sc.type] || sc.type).replace(/^[A-Z][a-z]/, (c) => c.toLowerCase())}</span>
            <strong>${X.esc(net(sc.title))}</strong>
            <span class="cases">${sc.exercises.map((e) => `<i class="${etat(sc, e)}" title="Exercice ${e.num}, ${ETATS[etat(sc, e)]}"></i>`).join("")}<span class="doux num">${tout ? `${nb(points(sc))} sur ${nb(total(sc))}` : n ? `${n} sur ${sc.exercises.length} faits` : `${sc.exercises.length} exercices, ${sc.duration_min} min`}</span></span>
            ${ico("suite", 22)}
          </button>`;
        }).join("")}</div>
      </div></li>`;
  }).join("")}
    ${F.exams.map((x) => `<li class="etape ${x.best_score != null ? "finie" : ""}"><span class="braise"><span>${ico("crayon", 18)}</span></span><div class="et-corps"><div class="et-info"><h3>Examen blanc</h3><p class="doux">${x.duration_min} minutes, en conditions réelles</p></div><div class="et-sujets"><button class="sujet-l" data-ex="${x.id}"><span class="ty">Examen</span><strong>${X.esc(x.title)}</strong><span class="cases"><span class="doux num">${x.best_score == null ? `${x.questions.length} questions` : `Meilleure note : ${nb(x.best_score)} sur 20`}</span></span>${ico("suite", 22)}</button></div></div></li>`).join("")}
    <li class="etape arrivee"><span class="braise"><span>${ico("horloge", 18)}</span></span><div class="et-corps"><div class="et-info"><h3>${X.cap(X.long(F.module.exam_date))}, ${F.module.exam_time.split(" ")[0]}</h3><p class="doux">L’examen.</p></div></div></li>
  </ol>`;
}
/* Résumé en tête de la page matière */
export function enTete() {
  const PC = cours();
  if (PC) {
    const b = bilanModule(X.fiche(), PC), s = b.suite, x = s?.e.it[s.k], v = Math.round(b.note * 2) / 2;
    return `<div class="ma-suite">
      ${s ? `<button class="reprendre" data-l="seance" data-e="${s.e.et.id}" data-k="${s.k}"><span>${b.n ? "Continuer" : "Commencer"}, ${nomEtape(PC, s.e.et)}</span><strong>${X.esc(x.titre)}</strong><span>${LIGNE[x.type][1]}${x.minutes ? `, ${x.minutes} min` : ""}</span></button>` : `<p class="tout-fait">Tout le parcours est fait. Reprends les points orange et rouges.</p>`}
      <div class="ma-fil"><span class="doux num" title="Calculé sur tes exercices et tes réponses, pondéré par le barème. C’est une estimation."><strong>${nb(v)} point${v >= 2 ? "s" : ""} acquis</strong> sur 20, objectif ${PC.cible}. Reste ${duree(b.reste)}.</span><span class="fil cible" style="--cible:${PC.cible * 5}%"><i style="width:${b.note * 5}%"></i></span></div>
    </div>`;
  }
  const S = scenarios(); if (!S.length) return "";
  const P = prochain(), n = S.reduce((t, s) => t + s.exercises.length, 0), d = S.reduce((t, s) => t + s.exercises.filter((e) => fait(s, e)).length, 0);
  return `<div class="ma-suite">
    ${P ? `<button class="reprendre" data-scen="${X.esc(P.sc.id)}" data-exo="${P.i}"><span>${d ? "Continuer" : "Commencer"}</span><strong>${X.esc(net(P.sc.title))}</strong><span>Exercice ${P.i + 1} sur ${P.sc.exercises.length}</span></button>` : `<p class="tout-fait">Tous les exercices sont faits.</p>`}
    <div class="ma-fil"><span class="doux num">${d} sur ${n} exercices</span><span class="fil"><i style="width:${(100 * d) / n}%"></i></span></div>
  </div>`;
}

/* ================= 3. Fiche de synthèse ================= */
export function vueFiche(boite) {
  const s = X.fiche().pack?.exam_strategy || {};
  boite.innerHTML = `<div class="fiche-outils"><button class="b pt" data-l="imprimer">${ico("imprimer", 17)} Imprimer</button></div>
    <article class="feuille fiche ${prefs().nuit ? "nuit" : ""}">
      <header class="f-tete"><span>${X.esc(X.nom(X.mod()))}</span><span>${X.mod()}, coefficient ${X.fiche().module.coef}</span></header>
      <h2>Fiche de synthèse</h2>
      ${s.overview ? `<div class="doc intro">${rendre(s.overview)}</div>` : ""}
      <div class="doc colonnes">${rendre(s.must_know_formulas_md || "")}</div>
      ${s.top_traps?.length ? `<section class="rouge"><h4>À ne pas rater le jour de l’examen</h4><ul>${s.top_traps.map((t) => `<li>${phrase(t)}</li>`).join("")}</ul></section>` : ""}
    </article>`;
}

/* Le cours du module, chapitre par chapitre : résumé (tiré des leçons) ou complet */
/* Résumé : dans chaque partie, les définitions, les formules, puis un tableau ou une liste, sinon les phrases clés */
function resumer(md) {
  const out = [], blocs = String(md).split(/(```[\s\S]*?```)/).flatMap((x, k) => (k % 2 ? [] : x.split(/\n\s*\n/))).map((x) => x.trim()).filter(Boolean);
  let titre = null, S = [];
  const gras = (x) => { const n = (x.match(/\*\*/g) || []).length; return n >= 2 && n % 2 === 0; };
  const clore = () => {
    const a = (g) => S.some((x) => x.g === g), un = (g) => S.find((x) => x.g === g), appui = un("tab") || un("liste"), cles = S.filter((x) => x.g === "cle");
    const garde = S.filter((x) => x.g === "def" || x === appui || (x.g === "for" && S.filter((y) => y.g === "for").indexOf(x) < 4) || (x.g === "cle" && cles.indexOf(x) < (appui || a("def") || a("for") ? 1 : 2)) || (x.g === "meth" && !a("def") && !appui));
    if (titre && garde.length) out.push(titre, ...garde.map((x) => x.b));
    S = [];
  };
  for (let b of blocs) {
    if (/^#{2,3} /.test(b)) { const [t, ...suite] = b.split("\n"); clore(); titre = /^#+ À savoir refaire/.test(t) ? null : t; if (!suite.length) continue; b = suite.join("\n"); }
    if (!titre || /^(\{\{|#)/.test(b)) continue;
    if (/^>/.test(b)) { const m = b.match(/^> \*\*(Définition|Méthode)\./); if (m) S.push({ g: m[1] === "Méthode" ? "meth" : "def", b }); continue; }
    if (/^\|/.test(b)) { S.push({ g: "tab", b }); continue; }
    if (b.split("\n").every((l) => /^`[^`]+`$/.test(l.trim()))) { S.push({ g: "for", b }); continue; }
    if (/^([-*]|\d+\.) /.test(b)) { S.push({ g: "liste", b }); continue; }
    const c = b.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý«*`])/).filter(gras).slice(0, 2).join(" ");
    if (c) S.push({ g: "cle", b: c });
  }
  clore();
  return out.join("\n\n");
}
const mots = (t) => String(t).replace(/```[\s\S]*?```/g, "").split(/\s+/).length;
export function vueCours(boite) {
  const P = cours(), C = P?.chapitres; if (!C) return;
  const g = { complet: false, ch: {}, ...X.garde("lecture") }, m = X.mod(), k = g.ch[m] === "tout" ? "tout" : Math.min(g.ch[m] || 0, C.length - 1), plein = !!g.complet;
  const texte = (id) => { const l = P.lecons[id]; return plein ? l.corps.replace(/^\{\{video:.*\}\}$/gm, "") : resumer(l.corps); };
  const temps = (c) => `${Math.max(1, Math.round(c.lecons.reduce((t, id) => t + mots(texte(id)), 0) / 180))} min`;
  const ou = (id) => { for (const e of P.etapes) { const j = e.seance.findIndex((x) => x.type === "lecon" && x.id === id); if (j >= 0) return [e.id, j]; } };
  const choix = k === "tout" ? C : [C[k]], bt = (v, t, c) => `<li><button data-l="chapitre" data-k="${v}" ${v === k ? 'aria-current="true"' : ""}><span>${X.esc(t)}</span><small class="num">${c}</small></button></li>`;
  boite.innerHTML = `<div class="lecture">
    <nav class="lc-nav" aria-label="Chapitres"><ol>${C.map((c, i) => bt(i, c.titre, `${c.lecons.length} leçon${c.lecons.length > 1 ? "s" : ""}, ${temps(c)}`)).join("")}${bt("tout", "Tout le cours", `${C.length} chapitres`)}</ol></nav>
    <div>
      <div class="lc-outils"><div class="lc-choix" role="group" aria-label="Longueur du texte"><button data-l="longueur" data-k="0" aria-pressed="${!plein}">Résumé</button><button data-l="longueur" data-k="1" aria-pressed="${plein}">Cours complet</button></div><button class="b pt" data-l="imprimer">${ico("imprimer", 17)} Imprimer</button></div>
      <article class="feuille lc-page ${prefs().nuit ? "nuit" : ""}">${choix.map((c) => `<section><h2>${X.esc(c.titre)}</h2>${c.lecons.map((id) => { const l = P.lecons[id], [e, j] = ou(id); return `<div class="lc-lecon"><h3>${X.esc(l.titre)}</h3><p class="objectif">${X.esc(l.objectif)}</p><div class="doc">${rendre(texte(id))}</div><button class="lc-vers" data-l="seance" data-e="${e}" data-k="${j}">Ouvrir la leçon et ses questions</button></div>`; }).join("")}</section>`).join("")}</article>
    </div></div>`;
}
const relire = (o) => { X.garde("lecture", { complet: false, ch: {}, ...X.garde("lecture"), ...o }); const b = $(".lecture")?.parentElement; if (b) { vueCours(b); $("#vue").scrollTo({ top: Math.min($("#vue").scrollTop, b.offsetTop) }); $(".lc-nav [aria-current]")?.focus({ preventScroll: true }); } };

/* ================= 4. Labo ================= */
let L = null; // { sc, i, g, d, bilan, aide:{}, fin } et, en séance : se:{ et, it, k }, lec, qs
const prefs = () => ({ d: "copie", taille: 1, nuit: false, part: 0.5, ...X.garde("labo") });
const regle = (o) => X.garde("labo", { ...prefs(), ...o });
export const laboOuvert = () => !!L;
const NOMS = { sujet: "Énoncé", cours: "Cours", copie: "Ma copie", corrige: "Corrigé" };
const genre = () => (L.se ? L.se.it[L.se.k].type : "exercice");
const vis = (f) => genre() === "exercice" && (L.g === f || L.d === f);
/* La leçon qui va avec un exercice */
const leconDe = (sc, e) => { for (const t of cours()?.etapes || []) for (const x of t.seance) if (x.type === "exercice" && x.sujet === sc.id && x.num === e.num) return x.lecon; return null; };

/* Une feuille se déplace au lieu de réapparaître : c'est le navigateur qui anime */
function passer(f, sens = "") {
  if (!document.startViewTransition || document.hidden || doux() || !L) return f();
  document.documentElement.dataset.sens = sens;
  const t = document.startViewTransition(() => L && f()); // le labo a pu être fermé entre-temps
  t.ready.catch(() => {}); // deux clics rapides : la première animation est simplement coupée
  t.finished.finally(() => delete document.documentElement.dataset.sens).catch(() => {});
}

const disposer = () => { L.g = "sujet"; L.d = fait(L.sc, ex()) ? "corrige" : prefs().d; L.lec = L.sc.examen ? null : leconDe(L.sc, ex()); };
function ouvre() {
  document.body.classList.add("en-labo");
  $("#labo").hidden = false;
  dessiner();
  $("#labo").focus({ preventScroll: true });
}
export function ouvrirLabo(sc, i = null) {
  if (sc.questions) sc = sujetExamen(sc);
  if (i == null) i = Math.max(0, sc.exercises.findIndex((e) => !fait(sc, e)));
  L = { sc, i: Math.min(i, sc.exercises.length - 1), mod: X.mod(), aide: {}, defil: {} };
  disposer(); if (sc.examen) L.d = "copie";
  ouvre();
}
/* Une étape du parcours : cours, exercices et contrôle à la suite */
/* Un objectif du planning : la première chose non faite parmi ses morceaux [étape, début, fin] */
export function ouvrirObjectif({ l, re, f }) {
  const P = cours(); if (!P) return;
  let choix = null;
  for (const [e, a, b] of re ? [] : l) { const et = P.etapes.find((x) => x.id === e), k = et ? seance(et).findIndex((x, j) => j >= a && j <= b && !x.fait) : -1; if (k >= 0) { choix = [e, k]; break; } }
  ouvrirSeance(...(choix || f || [l[0][0], l[0][1]]));
}
export function ouvrirSeance(id, k = null) {
  const et = cours()?.etapes.find((e) => e.id === id); if (!et) return;
  const it = seance(et);
  if (k == null) k = Math.max(0, it.findIndex((x) => !x.fait));
  L = { se: { et, it, k: 0 }, mod: X.mod(), aide: {}, defil: {} };
  poserItem(Math.min(+k, it.length - 1));
  ouvre();
}
function poserItem(k) {
  L.se.it = seance(L.se.et); L.se.k = k; L.bilan = false; L.fin = null; L.sc = null; L.lec = null; L.qs = null;
  const x = L.se.it[k];
  if (x.type === "exercice") { L.sc = x.sc; L.i = x.i; disposer(); }
  else if (x.type === "lecon") { L.lec = x.id; L.qs = quiz(x.l.questions.map((q, i) => ({ q, id: x.id, num: i + 1 })), true); }
  else L.qs = quiz(tirage(L.se.et));
}
export async function fermerLabo(redessine = true) {
  if (!L) return;
  await sauver.maintenant?.();
  clearInterval(L.tic); L = null;
  document.body.classList.remove("en-labo");
  $("#labo").hidden = true; $("#labo").innerHTML = "";
  if (redessine) X.rafraichir();
}

const ex = () => L.sc?.exercises[L.i];
const memo = () => $$("#labo .feuille").forEach((f) => (L.defil[f.dataset.f] = f.scrollTop));
function dessiner() {
  const { sc, se } = L, p = prefs(), e = ex(), G = L.bilan ? "bilan" : genre(), it = se?.it[se.k];
  if (se) X.garde("etude:dernier", { m: L.mod, e: se.et.id, k: se.k, t: it.titre });
  else if (!L.bilan && !sc.examen) X.garde("etude:dernier", { m: L.mod, s: sc.id, i: L.i, t: net(sc.title) });
  const src = G === "exercice" ? X.trouverDoc(sc.source_doc) : null, mn = se ? it.minutes : sc.duration_min;
  const R = $("#labo");
  R.className = p.nuit ? "nuit" : "";
  R.style.setProperty("--t", p.taille); R.style.setProperty("--part", p.part); R.style.setProperty("--part-c", p.partC || 0.62);
  const titre = se ? (L.bilan ? se.et.titre : it.titre) : net(sc.title);
  const sous = se ? (e0(se.et) ? "Les vrais sujets" : `Étape ${rang(cours(), se.et)}, ${se.et.titre}`) : X.nom(L.mod);
  const col = (c, F) => `<div class="colonne"><div class="intercal" role="tablist" aria-label="Feuille ${c === "g" ? "de gauche" : "de droite"}">${F.filter((f) => f !== "cours" || L.lec).map((f) => `<button role="tab" data-l="feuille" data-c="${c}" data-k="${f}" aria-selected="${L[c] === f}">${NOMS[f]}</button>`).join("")}</div>${FEUILLES[L[c]](sc, e)}</div>`;
  const poignee = '<div class="lb-poignee" role="separator" aria-orientation="vertical" aria-label="Largeur des feuilles" tabindex="0"></div>';
  R.innerHTML = `
  <header class="lb-tete">
    <button class="lb-i" data-l="quitter" aria-label="Revenir au parcours" title="Revenir au parcours (Échap)">${ico("retour")}</button>
    <div class="lb-titre"><strong>${X.esc(titre)}</strong><span class="doux">${X.esc(sous)}</span></div>
    <div class="lb-outils">
      ${G === "bilan" ? "" : `<button class="lb-i lb-chrono num" data-l="chrono" title="Lancer ou arrêter le chronomètre">${ico("horloge")}<span id="lb-temps">${L.fin ? "" : `${mn} min`}</span></button>`}
      ${src ? `<button class="lb-i" data-doc="${src.id}" title="Ouvrir le document d’origine" aria-label="Ouvrir le document d’origine">${ico("doc")}</button>` : ""}
      <button class="lb-i" data-l="tuteur" title="Demander au tuteur" aria-label="Demander au tuteur">${ico("bulle")}</button>
      <button class="lb-i" data-l="imprimer" title="Imprimer" aria-label="Imprimer">${ico("imprimer")}</button>
      <button class="lb-i lb-aa" data-l="taille" title="Taille du texte" aria-label="Taille du texte">Aa</button>
      <button class="lb-i" data-l="nuit" aria-pressed="${p.nuit}" title="Papier clair ou papier de nuit" aria-label="Papier de nuit">${ico("nuit")}</button>
      <button class="lb-i" data-a="plein" title="Plein écran (F11)" aria-label="Plein écran">${ico("plein")}</button>
    </div>
  </header>
  ${se ? railSeance() : `<nav class="lb-rail" aria-label="Exercices">${sc.exercises.map((x, k) => `<button data-l="exo" data-k="${k}" class="${etat(sc, x)}" ${k === L.i && !L.bilan ? 'aria-current="step"' : ""} title="${X.esc(x.title)}, ${ETATS[etat(sc, x)]}"><span class="num">${x.num}</span><small class="num">${fait(sc, x) ? nb((x.pts * suivi(sc, x).self_score) / 100) + "/" : ""}${nb(x.pts)}</small></button>`).join("")}
    <button data-l="bilan" class="note-t" ${L.bilan ? 'aria-current="step"' : ""} title="Bilan du sujet"><strong class="num">${nb(points(sc))}</strong><small>sur ${nb(total(sc))}</small></button></nav>`}
  <div class="lb-table ${G === "bilan" || G === "controle" ? "seul" : G}">${G === "bilan" ? (se ? bilanEtape() : bilan())
    : G === "lecon" ? `<div class="colonne">${FEUILLES.cours()}</div>${poignee}<div class="colonne">${feuilleQ()}</div>`
    : G === "controle" ? feuilleQ()
    : col("g", ["sujet", "cours", "copie"]) + poignee + col("d", ["copie", "corrige", "cours"])}</div>
  <footer class="lb-pied">${G === "bilan" ? (se ? piedEtape() : piedBilan()) : G === "exercice" ? pied(sc, e, sc.exercises.length) : piedCours()}</footer>`;
  $$("#labo .feuille").forEach((f) => (f.scrollTop = L.defil[f.dataset.f] || 0));
  brancherLabo();
}
function railSeance() {
  const { it, k, et } = L.se; let n = 0;
  return `<nav class="lb-rail se" aria-label="Étape">${it.map((x, j) => `<button data-l="item" data-k="${j}" class="${etatIt(x)}" ${j === k && !L.bilan ? 'aria-current="step"' : ""} title="${LIGNE[x.type][1]} : ${X.esc(x.titre)}, ${DIT[etatIt(x)]}"><span>${ico(LIGNE[x.type][0], 18)}</span><small>${x.type === "exercice" ? `Exo ${++n}` : LIGNE[x.type][1]}</small></button>`).join("")}
    <button data-l="bilan" class="note-t" ${L.bilan ? 'aria-current="step"' : ""} title="Bilan de l’étape"><strong class="num">${nb(Math.round(et.points * maitrise(it) * 10) / 10)}</strong><small>sur ${nb(et.points)}</small></button></nav>`;
}

const tete = (g, d) => `<header class="f-tete"><span>${g}</span><span class="num">${d}</span></header>`;
const FEUILLES = {
  cours: () => {
    const l = cours().lecons[L.lec], src = l.sources.map((x) => ({ x, d: X.trouverDoc(x.fichier) })).filter((x) => x.d);
    return `<article class="feuille lecon" data-f="cours:${L.lec}" tabindex="-1">
    ${tete(X.esc(X.nom(L.mod)), `${l.minutes} minutes`)}
    <h2>${X.esc(l.titre)}</h2>
    <p class="objectif">${X.esc(l.objectif)}</p>
    <div class="doc">${rendre(l.corps)}</div>
    ${src.length ? `<footer class="sources"><h4>Dans tes documents</h4>${src.map(({ x, d }) => `<button data-doc="${d.id}"${x.page ? ` data-page="${x.page}"` : ""}>${ico("doc", 17)}<span>${X.esc(d.title)}${x.page ? `, page ${x.page}` : ""}</span></button>`).join("")}</footer>` : ""}
  </article>`;
  },
  sujet: (sc, e) => `<article class="feuille sujet" data-f="sujet" tabindex="-1">
    ${tete(X.esc(X.nom(L.mod)), `Exercice ${e.num}, ${nb(e.pts)} ${e.pts > 1 ? "points" : "point"}`)}
    <h2>${X.esc(net(e.title))}</h2>
    ${(e.num === 1 || L.se) && sc.brief_md ? `<div class="doc contexte">${rendre(sc.brief_md)}</div>` : ""}
    <div class="doc">${rendre(e.prompt_md)}</div>
    ${aides(e)}
    ${sc.source_doc ? `<p class="f-source">D’après : ${X.esc(sc.source_doc)}</p>` : ""}
  </article>`,
  copie: (sc, e) => {
    const s = separe(suivi(sc, e).user_answer);
    return `<article class="feuille copie" data-f="copie" tabindex="-1">
    <div class="cp-outils" role="toolbar" aria-label="Outils d’écriture">
      <button data-w="b" title="Gras (Ctrl+B)"><b>G</b></button><button data-w="h" title="Titre">Titre</button><button data-w="ul" title="Liste" aria-label="Liste">${ico("liste", 18)}</button><button data-w="tab" title="Insérer un tableau" aria-label="Insérer un tableau">${ico("tableau", 18)}</button>
      <button data-w="sym" aria-pressed="false" title="Symboles">Σ √ α</button><span class="sep"></span>
      <button data-w="encre" aria-pressed="false" title="Dessiner sur la copie" aria-label="Dessiner sur la copie">${ico("crayon", 18)}</button><button data-w="gomme" aria-pressed="false" title="Gommer un trait" aria-label="Gommer un trait" hidden>${ico("gomme", 18)}</button><button data-w="defaire" title="Annuler le dernier trait" aria-label="Annuler le dernier trait" hidden>${ico("annuler", 18)}</button>
      <span class="cp-etat" role="status"></span>
      <div class="cp-sym" hidden>${(SYM[L.mod] || "" ).concat(SYM.tous).split(" ").map((c) => `<button data-s="${c}">${c}</button>`).join("")}</div>
    </div>
    <div class="cp-page">
      ${tampon(sc, e)}
      <div class="cp-texte" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Ta réponse à l’exercice ${e.num}" data-vide="Écris ta réponse ici." spellcheck="false">${s.texte ? versCopie(s.texte) : ""}</div>
      <svg class="cp-encre" aria-hidden="true"></svg>
    </div></article>`;
  },
  corrige: (sc, e) => `<article class="feuille corrige" data-f="corrige" tabindex="-1">
    ${tete("Corrigé", `Exercice ${e.num}`)}
    ${vis("copie") ? "" : tampon(sc, e)}
    <h2>${X.esc(net(e.title))}</h2>
    ${e.steps_md ? `<section class="methode"><h3>Comment s’y prendre</h3><div class="doc">${rendre(e.steps_md)}</div></section>` : ""}
    <section class="solution"><h3>Solution</h3><div class="doc">${e.solution_md ? rendre(e.solution_md) : "<p>Pas de corrigé pour cette question.</p>"}</div></section>
    ${e.traps?.length ? `<section class="rouge"><h4>Attention</h4><ul>${e.traps.map((t) => `<li>${phrase(t)}</li>`).join("")}</ul></section>` : ""}
  </article>`,
};
const aides = (e) => {
  const a = L.aide[e.num] || 0;
  if (vis("corrige") || !a) return "";
  return `<aside class="aide"><h4>Indice</h4><div class="doc">${rendre(e.hint_md)}</div>${a > 1 ? `<h4>Méthode</h4><div class="doc">${rendre(e.steps_md)}</div>` : ""}</aside>`;
};
/* La note, entourée au stylo rouge */
const tampon = (sc, e, neuf) => (fait(sc, e) ? `<div class="tampon ${neuf || L.neuf === cle(sc, e) ? "neuf" : ""}" aria-label="Ta note : ${nb((e.pts * suivi(sc, e).self_score) / 100)} sur ${nb(e.pts)}"><svg viewBox="0 0 120 84" aria-hidden="true"><path d="M97 17C74 3 30 4 14 27 1 47 18 74 56 77c36 3 58-16 55-37C108 20 82 9 50 12"/></svg><span class="num">${nb((e.pts * suivi(sc, e).self_score) / 100)}<small>/${nb(e.pts)}</small></span></div>` : "");

const pas = (sc, e) => { const v = suivi(sc, e).self_score; return [0, 25, 50, 75, 100].map((p) => `<button data-l="note" data-k="${p}" aria-pressed="${v != null && Math.abs(v - p) < 1}" class="num">${nb((e.pts * p) / 100)}</button>`).join(""); };
function pied(sc, e, n) {
  const a = L.aide[e.num] || 0, der = L.se ? false : L.i === n - 1, seul = !vis("corrige");
  const av = L.se ? L.se.k : L.i, act = L.se ? "item" : "exo";
  return `<button class="lb-nav" data-l="${act}" data-k="${av - 1}" ${av ? "" : "disabled"}>${ico("retour", 18)} Précédent</button>
  <div class="lb-milieu">${seul
    ? `${e.hint_md ? `<button class="b" data-l="aide" data-k="1" ${a ? "disabled" : ""}>Un indice</button>` : ""}${e.steps_md ? `<button class="b" data-l="aide" data-k="2" ${a > 1 ? "disabled" : ""}>La méthode</button>` : ""}<button class="b p" data-l="comparer">J’ai fini, voir le corrigé</button>`
    : `<span id="lb-q">${fait(sc, e) ? "Ta note" : "Combien de points aurais-tu ?"}</span><div class="notes" role="group" aria-labelledby="lb-q">${pas(sc, e)}<span class="doux num">sur ${nb(e.pts)}</span></div>${fait(sc, e) ? '<button class="b" data-l="refaire-ex">Refaire</button>' : ""}`}</div>
  <button class="lb-nav fin ${fait(sc, e) ? "pret" : ""}" data-l="${der ? "bilan" : act}" data-k="${av + 1}">${der ? "Voir le bilan" : "Suivant"} ${ico("suite", 18)}</button>`;
}

/* ---------- Questions : après une leçon, et au contrôle ---------- */
const mele = (T) => { for (let i = T.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [T[i], T[j]] = [T[j], T[i]]; } return T; };
const scoreQ = (x) => X.fiche().scenario_progress[`lecon_${x.id}:${x.num}`]?.self_score;
const quiz = (l, reprend) => {
  l.forEach((x) => { const c = x.q.choix; if (c) x.ordre = /ci-dessus|toutes les|aucune/i.test(c.map((y) => y.t).join(" ")) ? c.map((_, i) => i) : mele(c.map((_, i) => i)); });
  const i = l.findIndex((x) => scoreQ(x) == null);
  return { l, i: reprend ? Math.max(0, i) : 0, r: {}, fini: !!reprend && i < 0 };
};
/* Contrôle : les questions ratées d'abord, et trois rappels des étapes d'avant */
function tirage(et) {
  const P = cours(), k = P.etapes.indexOf(et);
  const de = (E) => E.flatMap((e) => e.seance.filter((x) => x.type === "lecon").flatMap((x) => P.lecons[x.id].questions.map((q, i) => ({ q, id: x.id, num: i + 1 }))));
  const tri = (T) => mele(T).sort((a, b) => (scoreQ(a) ?? 60) - (scoreQ(b) ?? 60));
  return mele([...tri(de([et])).slice(0, 7), ...tri(de(P.etapes.slice(0, k))).slice(0, 3)]);
}
function feuilleQ() {
  const Q = L.qs, ctl = genre() === "controle", n = Q.l.length, x = Q.l[Q.i], R = Q.r[Q.i];
  const val = (i) => Q.r[i]?.note ?? (ctl ? null : scoreQ(Q.l[i])), points = Q.l.map((_, i) => `<button data-l="q-va" data-k="${i}" class="${val(i) == null ? "" : val(i) >= 80 ? "acquis" : val(i) >= 50 ? "moyen" : "revoir"}" ${i === Q.i && !Q.fini ? 'aria-current="step"' : ""} aria-label="Question ${i + 1}"></button>`).join("");
  const T = `<article class="feuille questions" data-f="questions" tabindex="-1">${tete(ctl ? "Contrôle, sans le cours" : "Questions sur la leçon", Q.fini ? `${n} questions` : `${Q.i + 1} sur ${n}`)}<div class="q-fil">${points}</div>`;
  if (Q.fini) {
    const s = Q.l.map((_, i) => val(i) || 0), bon = s.filter((v) => v >= 80).length, rate = s.filter((v) => v < 80).length;
    return `${T}<h2>${bon} sur ${n} ${bon > 1 ? "justes" : "juste"}</h2><div class="doc"><p>${rate ? (ctl ? "Les questions ratées reviendront dans tes cartes et au prochain contrôle." : "Relis le passage du cours, puis refais celles qui coincent.") : ctl ? "L’étape est solide." : "C’est compris. Passe à la suite."}</p></div>
      ${rate ? `<ul class="q-rates">${Q.l.map((y, i) => (s[i] < 80 ? `<li>${rendre(y.q.q)}${ctl ? `<span class="note">Leçon : ${X.esc(cours().lecons[y.id].titre)}</span>` : ""}</li>` : "")).join("")}</ul>` : ""}
      <div class="q-bas">${rate ? '<button class="bp" data-l="q-rates">Refaire les ratées</button>' : ""}<button class="bp clair" data-l="q-tout">Tout refaire</button></div></article>`;
  }
  const multi = x.q.choix && x.q.choix.filter((c) => c.ok).length > 1;
  return `${T}<div class="doc q-texte">${rendre(x.q.q)}</div>
    ${x.q.choix ? `<div class="q-choix ${R?.vu ? "vu" : ""}">${x.ordre.map((j) => { const c = x.q.choix[j], pris = R?.pris?.includes(j); return `<button data-l="q-choix" data-k="${j}" ${R?.vu ? "disabled" : ""} aria-pressed="${!!pris}" class="${R?.vu ? (c.ok ? "juste" : pris ? "faux" : "") : ""}"><i>${R?.vu && c.ok ? ico("ok", 16) : R?.vu && pris ? ico("fermer", 15) : ""}</i><span>${rendre(c.t).replace(/^<p>([\s\S]*)<\/p>$/, "$1")}</span></button>`; }).join("")}</div>${multi && !R?.vu ? '<p class="note">Plusieurs réponses sont justes.</p>' : ""}`
      : `<textarea class="q-ecrit" aria-label="Ta réponse" placeholder="Écris ta réponse, même en deux mots." ${R?.vu ? "readonly" : ""}>${X.esc(R?.txt || "")}</textarea>`}
    ${R?.vu ? `<section class="q-rep">${x.q.choix ? "" : "<h4>Réponse attendue</h4>"}<div class="doc">${rendre(x.q.r)}</div></section>
      <div class="q-bas">${x.q.choix || R.note != null ? `<button class="bp" data-l="q-suite">${Q.i === n - 1 ? "Terminer" : "Question suivante"}</button>` : `<span>Tu avais</span><button class="bp clair" data-l="q-note" data-k="0">Faux</button><button class="bp clair" data-l="q-note" data-k="50">À moitié</button><button class="bp" data-l="q-note" data-k="100">Juste</button>`}</div>`
      : `<div class="q-bas">${x.q.choix && !multi ? "" : `<button class="bp" data-l="q-voir">${multi ? "Vérifier" : "Voir la réponse"}</button>`}</div>`}
  </article>`;
}
const redessineQ = () => { const f = $(".feuille.questions"); f.outerHTML = feuilleQ(); $(".lb-pied").innerHTML = piedCours(); if (L.se) $(".lb-rail").outerHTML = railSeance(); };
async function noterQ(note) {
  const Q = L.qs, x = Q.l[Q.i], R = (Q.r[Q.i] ||= {}); R.note = note;
  X.son(note >= 80 ? "juste" : note >= 50 ? "choix" : "faux");
  X.fiche().scenario_progress[`lecon_${x.id}:${x.num}`] = { self_score: note, user_answer: R.txt || "" };
  L.se.it = seance(L.se.et);
  const r = await X.api("scenarios/exercise/save", { scenario_id: "lecon_" + x.id, exercise_num: x.num, module_code: L.mod, self_score: note, status: note >= 80 ? "mastered" : note >= 50 ? "partial" : "failed", revealed_level: 3, user_answer: R.txt || "", axes: [], prompt_preview: x.q.q, solution_preview: (x.q.choix ? x.q.choix.filter((c) => c.ok).map((c) => c.t).join(" ; ") + "\n" : "") + x.q.r });
  if (r?.fifa) X.majProfil(L.mod, r.fifa);
}
async function suiteQ() {
  const Q = L.qs, n = Q.l.length;
  if (Q.i < n - 1) Q.i++; else Q.fini = true;
  if (Q.fini && genre() === "controle") {
    const v = Math.round(Q.l.reduce((t, _, i) => t + (Q.r[i]?.note || 0), 0) / n), id = "controle_" + L.se.et.id;
    X.fiche().scenario_progress[id + ":1"] = { self_score: v, user_answer: "" }; L.se.it = seance(L.se.et);
    X.api("scenarios/exercise/save", { scenario_id: id, exercise_num: 1, module_code: L.mod, self_score: v, status: v >= 80 ? "mastered" : v >= 50 ? "partial" : "in_progress", revealed_level: 3, user_answer: "", axes: [] }).catch(console.error);
  }
  passer(redessineQ, "avant");
}
function piedCours() {
  const { k, it } = L.se, ctl = genre() === "controle", x = it[k], pret = ctl ? x.fait : x.fait || L.qs.fini;
  return `<button class="lb-nav" data-l="item" data-k="${k - 1}" ${k ? "" : "disabled"}>${ico("retour", 18)} Précédent</button>
  <div class="lb-milieu"><span class="doux">${ctl ? "Ferme le cours et réponds de mémoire." : it[k + 1]?.type === "exercice" ? `Ensuite, l’exercice : ${X.esc(it[k + 1].titre)}` : ""}</span></div>
  <button class="lb-nav fin ${pret ? "pret" : ""}" data-l="${ctl ? "bilan" : "lu"}">${ctl ? "Voir le bilan" : x.fait ? "Suivant" : "Leçon terminée"} ${ico("suite", 18)}</button>`;
}

/* ---------- Vidéos : à leur place dans la leçon ---------- */
const VID = (v) => (v.fichier ? `<video controls autoplay src="cours/vid/${encodeURIComponent(v.fichier)}${v.debut_s ? `#t=${v.debut_s}${v.fin_s ? "," + v.fin_s : ""}` : ""}"></video>`
  : `<iframe title="${X.esc(v.titre)}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen src="https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&hl=fr&cc_lang_pref=fr${v.langue && v.langue !== "fr" ? "&cc_load_policy=1" : ""}${v.debut_s ? `&start=${Math.floor(v.debut_s)}` : ""}${v.fin_s ? `&end=${Math.ceil(v.fin_s)}` : ""}"></iframe>`);
const LG = { en: "en anglais", ar: "en arabe", fr: "" };
function poserVideos() {
  const V = cours()?.lecons[L.lec]?.videos || [];
  for (const d of $$("#labo .video[data-v-id]")) {
    const v = V.find((x) => x.id === d.dataset.vId); if (!v) { d.remove(); continue; }
    const passage = v.debut_s || v.fin_s ? `Regarde de ${X.hms(v.debut_s || 0)} à ${X.hms(v.fin_s || v.duree_s)}` : X.hms(v.duree_s);
    d.innerHTML = `<button data-l="video" data-k="${v.id}"><span class="v-img">${v.fichier ? `<img loading="lazy" alt="" src="cours/vid/${encodeURIComponent(v.fichier.replace(/\.\w+$/, ".jpg"))}">` : `<img loading="lazy" alt="" src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg">`}<i>${ico("lire", 26)}</i></span><span class="v-txt"><strong>${X.esc(v.titre)}</strong><span>${X.esc(v.chaine)}, ${passage}${LG[v.langue] ? ", " + LG[v.langue] : ""}</span><span class="v-pq">${X.esc(v.pourquoi)}</span></span></button>`;
  }
}

/* ---------- Bilan ---------- */
function apres() {
  const id = L.sc.id, S = etapes().flatMap((s) => s.sc);
  const k = S.findIndex((s) => s.id === id);
  return S.slice(k + 1).concat(S.slice(0, Math.max(k, 0))).find((s) => s.exercises.some((e) => !fait(s, e)));
}
function bilan() {
  const { sc } = L, n = sc.exercises.filter((e) => fait(sc, e)).length, T = total(sc), P = points(sc), R = sc.exercises.filter((e) => fait(sc, e) && suivi(sc, e).self_score < 80);
  return `<article class="feuille bilan">
    ${tete(X.esc(X.nom(L.mod)), "Bilan")}
    <h2>${X.esc(net(sc.title))}</h2>
    <p class="b-note"><span class="num">${nb((P * 20) / T)}</span> sur 20${n < sc.exercises.length ? `, avec ${n} exercice${n > 1 ? "s" : ""} noté${n > 1 ? "s" : ""} sur ${sc.exercises.length}` : ""}</p>
    <table class="livre"><thead><tr><th>Exercice</th><th class="n">Points</th><th>État</th><th></th></tr></thead><tbody>${sc.exercises.map((e, k) => `<tr><td>${e.num}. ${X.esc(e.title)}</td><td class="n">${fait(sc, e) ? nb((e.pts * suivi(sc, e).self_score) / 100) : "–"} / ${nb(e.pts)}</td><td><i class="pastille ${etat(sc, e)}"></i>${X.cap(ETATS[etat(sc, e)])}</td><td><button class="lien" data-l="exo" data-k="${k}">${fait(sc, e) ? "Revoir" : "Faire"}</button></td></tr>`).join("")}</tbody></table>
    ${n === sc.exercises.length ? `<p class="b-mot">${R.length ? `À reprendre en priorité : ${R.sort((a, b) => suivi(sc, a).self_score - suivi(sc, b).self_score).slice(0, 2).map((e) => X.esc(e.title.toLowerCase())).join(", puis ")}.` : "Tout est acquis sur ce sujet. Tu peux avancer."}</p>` : ""}
    <div id="b-ia"></div>
  </article>`;
}
function piedBilan() {
  const { sc } = L, complet = sc.exercises.every((e) => fait(sc, e)), s = sc.examen ? null : apres();
  return `<button class="lb-nav" data-l="quitter">${ico("retour", 18)} Le chemin</button><div class="lb-milieu">${sc.examen
    ? `${X.IA() ? '<button class="b" data-l="corriger-ia">Faire corriger par DeepSeek</button>' : ""}<button class="b p" data-l="rendre" ${complet ? "" : "disabled"}>${complet ? "Enregistrer ma note" : "Note toutes les questions pour enregistrer"}</button>`
    : s ? `<span class="doux">Ensuite</span><button class="b p" data-l="sujet" data-k="${X.esc(s.id)}">${X.esc(net(s.title))}</button>` : "<span>Tu as fait tous les sujets de cette matière.</span>"}</div><span></span>`;
}

function bilanEtape() {
  const { et, it } = L.se, m = maitrise(it), rev = it.filter((x) => x.fait && x.type !== "lecon" && x.val < 80).sort((a, b) => a.val - b.val);
  return `<article class="feuille bilan" data-f="bilan">
    ${tete(X.esc(X.nom(L.mod)), "Bilan de l’étape")}
    <h2>${X.esc(et.titre)}</h2>
    <p class="b-note"><span class="num">${nb(Math.round(et.points * m * 10) / 10)}</span> point${et.points * m >= 2 ? "s" : ""} acquis sur les ${nb(et.points)} que vaut cette étape à l’examen</p>
    <table class="livre"><thead><tr><th>Travail</th><th>État</th><th></th></tr></thead><tbody>${it.map((x, k) => `<tr><td>${LIGNE[x.type][1]}${x.type === "controle" ? "" : `. ${X.esc(x.titre)}`}</td><td><i class="pastille ${etatIt(x)}"></i>${X.cap(DIT[etatIt(x)])}</td><td><button class="lien" data-l="item" data-k="${k}">${x.fait ? "Revoir" : "Faire"}</button></td></tr>`).join("")}</tbody></table>
    ${it.every((x) => x.fait) ? `<p class="b-mot">${rev.length ? `À reprendre en priorité : ${X.esc(rev[0].titre)}.` : "Tout est acquis sur cette étape. Tu peux avancer."}</p>` : ""}
  </article>`;
}
function piedEtape() {
  const E = cours().etapes, s = E[E.indexOf(L.se.et) + 1];
  return `<button class="lb-nav" data-l="quitter">${ico("retour", 18)} Le parcours</button><div class="lb-milieu">${s ? `<span class="doux">Ensuite</span><button class="b p" data-l="seance" data-e="${s.id}">${X.esc(s.titre)}</button>` : "<span>C’était la dernière étape. Il reste les examens blancs.</span>"}</div><span></span>`;
}

/* ---------- Enregistrement ---------- */
let minuteur;
function sauver() {
  const { sc, mod } = L, e = ex(), T = $(".cp-texte"), etiq = $(".cp-etat");
  if (!T) return;
  const rep = assemble(versTexte(T), L.traits || []);
  const envoie = async () => {
    clearTimeout(minuteur); sauver.maintenant = null;
    try { await poser(sc, e, { user_answer: rep }, mod); if (etiq) etiq.textContent = "Enregistré"; }
    catch { if (etiq) etiq.textContent = "Non enregistré. Réessaie dans un instant."; }
  };
  if (etiq) etiq.textContent = "";
  if (sc.examen) return envoie();
  X.fiche().scenario_progress[cle(sc, e)] = { ...suivi(sc, e), user_answer: rep };
  clearTimeout(minuteur); sauver.maintenant = envoie; minuteur = setTimeout(envoie, 600);
}
async function poser(sc, e, o, mod = L.mod) {
  if (sc.examen) { const c = carnetExamen(sc); if ("user_answer" in o) c.r[e.num] = o.user_answer; if ("self_score" in o) c.n[e.num] = o.self_score; X.garde(cEx(sc.examen), c); return {}; }
  const F = X.fiche(), s = { ...suivi(sc, e), ...o };
  F.scenario_progress[cle(sc, e)] = s;
  const note = "self_score" in o;
  const r = await X.api("scenarios/exercise/save", {
    scenario_id: sc.id, exercise_num: e.num, module_code: mod, self_score: s.self_score,
    status: s.self_score == null ? "in_progress" : s.self_score >= 80 ? "mastered" : s.self_score >= 50 ? "partial" : "failed",
    revealed_level: 3, user_answer: s.user_answer || "", axes: e.axes || [],
    ...(note ? { prompt_preview: `${e.title} : ${e.prompt_md}`, solution_preview: e.solution_md } : {}),
  });
  if (note && r?.fifa) X.majProfil(mod, r.fifa);
  return r;
}
async function noter(v) {
  const { sc } = L, e = ex();
  await sauver.maintenant?.();
  const r = await poser(sc, e, { self_score: v });
  L.neuf = cle(sc, e);
  X.son(v >= 80 ? "juste" : v >= 50 ? "valider" : "faux");
  if (L.se) L.se.it = seance(L.se.et);
  if (!cours() && !sc.examen && sc.exercises.every((x) => fait(sc, x))) {
    const st = etapes().find((s) => s.sc.some((y) => y.id === sc.id));
    if (st && !finie(st) && st.sc.every((y) => y.exercises.every((x) => fait(y, x)))) { X.fiche().roadmap_progress[st.step_id] = true; await X.api("roadmap/toggle", { step_id: st.step_id, module_code: L.mod, done: true }); X.info("Étape terminée. Elle s’allume sur ton chemin."); }
  }
  // On garde la lecture en place : seuls la note, le rail et le pied changent
  memo(); dessiner();
  $(`.notes [data-k="${v}"]`)?.focus({ preventScroll: true });
  L.neuf = null;
  if (r?.auto_card_created) X.info("Une carte de révision a été créée pour cet exercice.");
}

/* ---------- Copie : écrire et dessiner ---------- */
const SYM = {
  tous: "× ÷ ± ≤ ≥ ≠ ≈ → ⇒ ⇔ ∞ √ ∑ ∏ ∫ ∈ ∩ ∪ ½ ² ³ ⁿ ₀ ₁ ₂ ᵢ ⱼ α β γ δ λ μ π σ θ φ ω Δ Σ Ω ✓",
  SM: "⊕ · ₂ ₈ ₁₀ ₁₆ ", IALGB1: "∀ ∃ ¬ ∧ ∨ ∘ ⊂ ∅ ℕ ℤ ℚ ℝ ℂ ", IANAL1: "∀ ∃ ε ℕ ℝ → ⌊ ⌋ ", HIST: "",
};
const insere = (h) => { document.execCommand("insertHTML", false, h); };
function brancherCopie() {
  const T = $(".cp-texte"), S = $(".cp-encre"), page = $(".cp-page"); if (!T) return;
  L.traits = separe(suivi(L.sc, ex()).user_answer).encre;
  document.execCommand("defaultParagraphSeparator", false, "p"); document.execCommand("styleWithCSS", false, false);
  const ajuste = () => { const w = page.clientWidth || 1; S.setAttribute("viewBox", `0 0 1000 ${Math.round((1000 * page.scrollHeight) / w)}`); };
  const peint = () => { ajuste(); S.innerHTML = L.traits.map((t, k) => `<path data-t="${k}" d="${trace(t)}"/>`).join(""); };
  const trace = (t) => { let d = `M${t[0]} ${t[1]}`; for (let i = 2; i < t.length - 2; i += 2) d += `Q${t[i]} ${t[i + 1]} ${(t[i] + t[i + 2]) / 2} ${(t[i + 1] + t[i + 3]) / 2}`; return t.length > 2 ? d + `L${t.at(-2)} ${t.at(-1)}` : d + "h.1"; };
  const vide = () => T.classList.toggle("vide", !T.textContent.trim() && !T.querySelector("table,li,h4"));
  vide(); peint();
  T.onfocus = () => { if (!T.firstChild) { T.innerHTML = "<p><br></p>"; vaCase(T.firstChild); } };
  T.oninput = () => { if (!T.firstChild) T.onfocus(); vide(); sauver(); ajuste(); };
  T.onpaste = (e) => { e.preventDefault(); const x = e.clipboardData.getData("text/plain"); insere(versCopie(x.replace(/\r/g, "").trim()) || ""); };
  T.onkeydown = (e) => {
    const td = getSelection().anchorNode && (getSelection().anchorNode.nodeType === 1 ? getSelection().anchorNode : getSelection().anchorNode.parentElement)?.closest?.("td");
    if (e.key === "Tab" && td) {
      e.preventDefault();
      const C = [...td.closest("table").querySelectorAll("td")]; let k = C.indexOf(td) + (e.shiftKey ? -1 : 1);
      if (k >= C.length) { const r = td.parentElement.cloneNode(true); [...r.cells].forEach((c) => (c.innerHTML = "<br>")); td.closest("tbody,table").append(r); vaCase(r.cells[0]); sauver(); ajuste(); }
      else if (k >= 0) vaCase(C[k]);
    } else if (e.key === "Enter" && td) { e.preventDefault(); const r = td.parentElement.nextElementSibling; if (r) vaCase(r.cells[td.cellIndex]); else { let p = td.closest("table").nextElementSibling; if (!p) { p = document.createElement("p"); p.innerHTML = "<br>"; T.append(p); } vaCase(p); } }
  };
  const vaCase = (c) => { const r = document.createRange(); r.selectNodeContents(c); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
  let outil = null, cur = null;
  const mode = (o) => { outil = o; page.dataset.outil = o || ""; $$('[data-w="gomme"],[data-w="defaire"]').forEach((b) => (b.hidden = !o)); $('[data-w="encre"]').setAttribute("aria-pressed", o === "encre"); $('[data-w="gomme"]').setAttribute("aria-pressed", o === "gomme"); T.contentEditable = !o; };
  const pt = (e) => { const r = S.getBoundingClientRect(), k = 1000 / r.width; return [Math.round((e.clientX - r.left) * k), Math.round((e.clientY - r.top) * k)]; };
  const gomme = (e) => { const p = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.dataset?.t); if (p) { L.traits.splice(+p.dataset.t, 1); peint(); sauver(); } };
  S.onpointerdown = (e) => { if (!outil) return; e.preventDefault(); S.setPointerCapture(e.pointerId); if (outil === "gomme") { cur = "g"; return gomme(e); } cur = pt(e); L.traits.push(cur); peint(); };
  S.onpointermove = (e) => {
    if (!cur) return; if (cur === "g") return gomme(e);
    const [x, y] = pt(e), a = cur.at(-2), b = cur.at(-1); if (Math.hypot(x - a, y - b) < 4) return;
    cur.push(x, y); S.lastElementChild?.setAttribute("d", trace(cur));
  };
  S.onpointerup = S.onpointercancel = () => { if (!cur) return; if (cur !== "g") sauver(); cur = null; };
  $(".cp-outils").onmousedown = (e) => { if (e.target.closest("button")) e.preventDefault(); };
  $(".cp-outils").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.s) { if (outil) mode(null); T.focus(); document.execCommand("insertText", false, b.dataset.s); return; }
    const w = b.dataset.w;
    if (w === "encre" || w === "gomme") return mode(outil === w ? null : w);
    if (w === "defaire") { L.traits.pop(); peint(); return sauver(); }
    if (w === "sym") { const s = $(".cp-sym"); s.hidden = !s.hidden; b.setAttribute("aria-pressed", !s.hidden); return; }
    if (outil) mode(null);
    T.focus();
    if (w === "b") document.execCommand("bold");
    if (w === "h") { const h = getSelection().anchorNode?.parentElement?.closest("h4") || getSelection().anchorNode?.closest?.("h4"); document.execCommand("formatBlock", false, h ? "p" : "h4"); }
    if (w === "ul") document.execCommand("insertUnorderedList");
    if (w === "tab") { insere(`<table>${`<tr>${"<td><br></td>".repeat(4)}</tr>`.repeat(3)}</table><p><br></p>`); const t = $$("table", T).at(-1); if (t) vaCase(t.rows[0].cells[0]); }
  };
  new ResizeObserver(ajuste).observe(page);
}

function brancherLabo() {
  poserVideos();
  brancherCopie();
  const P = $(".lb-poignee"), R = $("#labo"), table = $(".lb-table"), lec = table.classList.contains("lecon"), cle = lec ? "partC" : "part", ici = () => prefs()[cle] || (lec ? 0.62 : 0.5);
  if (P) {
    const pose = (v) => { v = Math.min(0.7, Math.max(0.3, v)); R.style.setProperty(lec ? "--part-c" : "--part", v); return v; };
    P.onpointerdown = (e) => {
      P.setPointerCapture(e.pointerId); let v = ici();
      P.onpointermove = (m) => { const r = table.getBoundingClientRect(); v = pose((m.clientX - r.left) / r.width); };
      P.onpointerup = () => { P.onpointermove = P.onpointerup = null; regle({ [cle]: v }); };
    };
    P.onkeydown = (e) => { if (/^Arrow(Left|Right)$/.test(e.key)) regle({ [cle]: pose(ici() + (e.key === "ArrowLeft" ? -0.03 : 0.03)) }); };
    P.ondblclick = () => regle({ [cle]: pose(lec ? 0.62 : 0.5) });
  }
  compter();
}
const dureeMin = () => (L.se ? L.se.it[L.se.k].minutes : L.sc.duration_min);
function compter() {
  clearInterval(L.tic);
  const t = () => {
    const e = $("#lb-temps"); if (!e || !L) return;
    const r = L.fin ? (L.fin - Date.now()) / 1000 : null;
    e.textContent = r === null ? `${dureeMin()} min` : r > 0 ? X.hms(r) : "Terminé";
    e.parentElement.classList.toggle("tard", r !== null && r < 300);
  };
  t(); if (L.fin) L.tic = setInterval(t, 1000);
}

/* ---------- Actions ---------- */
async function va(k, i) {
  await sauver.maintenant?.();
  const sens = L.bilan || i > L.i ? "avant" : "arriere";
  passer(() => { L.defil = {}; L.bilan = k === "bilan"; if (!L.bilan) { L.i = i; disposer(); if (L.sc.examen) L.d = "copie"; } dessiner(); }, sens);
}
const ACT = {
  quitter: () => fermerLabo(),
  /* Changer la feuille d'un côté ; si elle est déjà de l'autre côté, elles s'échangent */
  feuille: async (b) => { const c = b.dataset.c, o = c === "g" ? "d" : "g", k = b.dataset.k; if (L[c] === k) return; await sauver.maintenant?.(); memo(); passer(() => { if (L[o] === k) L[o] = L[c]; L[c] = k; if (L.g === "sujet" && L.d !== "cours") regle({ d: L.d }); dessiner(); }, "mode"); },
  comparer: async () => { await sauver.maintenant?.(); memo(); const vide = !separe(suivi(L.sc, ex()).user_answer).texte.trim() && !separe(suivi(L.sc, ex()).user_answer).encre.length; passer(() => { L.g = vide ? "sujet" : "copie"; L.d = "corrige"; dessiner(); }, "mode"); },
  "refaire-ex": () => { memo(); passer(() => { L.g = "sujet"; L.d = "copie"; dessiner(); }, "mode"); },
  seance: async (b) => { await sauver.maintenant?.(); const f = () => ouvrirSeance(b.dataset.e, b.dataset.k ?? null); L ? passer(f, "avant") : f(); },
  item: async (b) => { const k = +b.dataset.k; if (k === L.se.k && !L.bilan) return; await sauver.maintenant?.(); const s = L.bilan || k > L.se.k ? "avant" : "arriere"; passer(() => { L.defil = {}; poserItem(k); dessiner(); }, s); },
  lu: async () => { const x = L.se.it[L.se.k]; if (!x.fait) { X.fiche().roadmap_progress[x.id] = true; await X.api("roadmap/toggle", { step_id: x.id, module_code: L.mod, done: true }); } const k = L.se.k + 1; passer(() => { L.defil = {}; poserItem(k); dessiner(); }, "avant"); },
  "q-va": (b) => { L.qs.i = +b.dataset.k; L.qs.fini = false; redessineQ(); },
  "q-choix": async (b) => { const Q = L.qs, x = Q.l[Q.i], R = (Q.r[Q.i] ||= {}), j = +b.dataset.k, multi = x.q.choix.filter((c) => c.ok).length > 1; R.pris ||= []; if (multi) { R.pris = R.pris.includes(j) ? R.pris.filter((y) => y !== j) : [...R.pris, j]; return redessineQ(); } R.pris = [j]; R.vu = true; const p = noterQ(x.q.choix[j].ok ? 100 : 0); redessineQ(); return p; },
  "q-voir": async () => { const Q = L.qs, x = Q.l[Q.i], R = (Q.r[Q.i] ||= {}); if (x.q.choix) { R.pris ||= []; R.vu = true; const p = noterQ(x.q.choix.every((c, i) => c.ok === R.pris.includes(i)) ? 100 : 0); redessineQ(); return p; } R.txt = $(".q-ecrit").value; R.vu = true; redessineQ(); $(".q-rep").scrollIntoView({ block: "nearest", behavior: doux() ? "auto" : "smooth" }); },
  "q-note": async (b) => { const p = noterQ(+b.dataset.k); await suiteQ(); return p; },
  "q-suite": suiteQ,
  "q-rates": () => { const Q = L.qs; L.qs = { ...quiz(Q.l.filter((x) => scoreQ(x) < 80).map(({ q, id, num }) => ({ q, id, num }))), i: 0, fini: false }; redessineQ(); },
  "q-tout": () => { const x = L.se.it[L.se.k]; L.qs = { ...quiz(x.type === "lecon" ? x.l.questions.map((q, i) => ({ q, id: x.id, num: i + 1 })) : tirage(L.se.et)), i: 0, fini: false }; redessineQ(); },
  chapitre: (b) => relire({ ch: { ...X.garde("lecture")?.ch, [X.mod()]: b.dataset.k === "tout" ? "tout" : +b.dataset.k } }),
  longueur: (b) => relire({ complet: b.dataset.k === "1" }),
  video: (b) => { const v = cours().lecons[L.lec].videos.find((x) => x.id === b.dataset.k); X.pauseMusique(); b.insertAdjacentHTML("beforebegin", `<div class="v-ecran">${VID(v)}</div>`); b.disabled = true; },
  exo: (b) => { const i = +b.dataset.k; if (i === L.i && !L.bilan) return; return va("exo", i); },
  bilan: async () => { if (L.bilan) return; if (!L.se) return va("bilan", L.sc.exercises.length); await sauver.maintenant?.(); passer(() => { L.se.it = seance(L.se.et); L.bilan = true; dessiner(); }, "avant"); if (L.se.it.every((x) => x.fait)) X.son("reussite"); },
  sujet: async (b) => { const s = scenarios().find((x) => x.id === b.dataset.k); passer(() => ouvrirLabo(s), "avant"); },
  note: (b) => noter(+b.dataset.k),
  aide: (b) => { L.aide[ex().num] = Math.max(L.aide[ex().num] || 0, +b.dataset.k); const s = $(".feuille.sujet"), v = $(".aide", s); v?.remove(); (s.querySelector(".f-source") || s.lastElementChild).insertAdjacentHTML("beforebegin", aides(ex())); $(".lb-pied").innerHTML = pied(L.sc, ex(), L.sc.exercises.length); $(".aide", s).scrollIntoView({ block: "nearest", behavior: doux() ? "auto" : "smooth" }); },
  chrono: () => { L.fin = L.fin ? null : Date.now() + dureeMin() * 60000; compter(); },
  taille: () => { const T = [0.9, 1, 1.12, 1.26], t = T[(T.indexOf(prefs().taille) + 1) % 4]; regle({ taille: t }); $("#labo").style.setProperty("--t", t); },
  nuit: (b) => { const n = !prefs().nuit; regle({ nuit: n }); $("#labo").classList.toggle("nuit", n); b.setAttribute("aria-pressed", n); },
  imprimer: () => window.print(),
  tuteur: () => { const e = ex(); if (!e || genre() !== "exercice") { const l = cours()?.lecons[L.lec]; return X.tuteur(L.mod, l ? `Leçon : ${l.titre}\n${l.corps.replace(/```svg[\s\S]*?```/g, "").slice(0, 6000)}` : L.se.et.titre); } X.tuteur(L.mod, `Sujet : ${L.sc.title}\nExercice ${e.num} : ${e.title}\nÉnoncé : ${e.prompt_md}`); },
  rendre: async () => { const x = L.sc.examen; await X.api(`exams/${x.id}/auto`, { score_20: (points(L.sc) / total(L.sc)) * 20 }); localStorage.removeItem(cEx(x)); X.info("Note enregistrée."); await X.recharger(); await fermerLabo(); },
  "corriger-ia": async (b) => {
    const { sc } = L; b.disabled = true; b.textContent = "Correction en cours…";
    try {
      const r = Object.fromEntries(Object.entries(carnetExamen(sc).r).map(([k, v]) => [k, separe(v).texte]));
      const d = await X.api(`exams/${sc.examen.id}/grade`, { answers: r, model: X.modele() });
      $("#b-ia").innerHTML = `<h3>Correction de DeepSeek : ${nb(d.score_20)} sur 20</h3><p>${X.esc(d.summary)}</p>${(d.questions || []).map((q) => `<section class="q"><span class="qn">${q.num}</span><div class="doc"><p><strong>${nb(q.earned)} sur ${nb(q.max_pts)}</strong></p><p>${X.esc(q.feedback)}</p>${rendre(q.ideal_answer || "")}</div></section>`).join("")}`;
      b.remove();
    } catch (z) { b.disabled = false; b.textContent = "Faire corriger par DeepSeek"; throw z; }
  },
};
document.addEventListener("click", (e) => {
  const r = e.target.closest("[data-refaire]"); if (r) return refaire(r);
  const b = e.target.closest("[data-l]"); if (!b || b.disabled) return;
  X.essai(async () => ACT[b.dataset.l]?.(b))();
});
document.addEventListener("keydown", (e) => {
  if (!L || !$("#lecteur").hidden || !$("#tiroir").hidden || $("dialog")) return;
  if (e.key === "Escape") { if (document.activeElement?.closest?.(".cp-texte,.tab,.q-ecrit")) document.activeElement.blur(); else fermerLabo(); }
  if (e.altKey && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); const d = e.key === "ArrowLeft" ? -1 : 1; if (L.se) { const k = L.se.k + d; if (k >= 0 && k < L.se.it.length) ACT.item({ dataset: { k } }); return; } const i = L.i + d; if (i >= 0 && i < L.sc.exercises.length) va("exo", i); }
});
// Changer de fenêtre ou fermer l'app n'attend pas le minuteur : la copie part tout de suite
for (const t of ["blur", "pagehide"]) addEventListener(t, () => sauver.maintenant?.());
