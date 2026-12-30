import { Scene, AmbianceEngine } from "./scene.js?v=4";
import {
  renderGlobalFifaHero,
  renderModuleFifaBanner,
  renderModuleFifaCard,
  renderTrendChart,
  statColor,
} from "./fifa.js?v=4";
import { phrase } from "./papier.js?v=5";
import { brancher, vueCentre, vueChemin, vueFiche, vueExamen, vueCours, enTete, chargerParcours, ouvrirSeance, ouvrirObjectif, ouvrirLabo, fermerLabo, laboOuvert } from "./etude.js?v=6";
import { atelier } from "./atelier.js?v=1";
import { Musique } from "./musique.js?v=5";
import { son as bip, volumeSons } from "./sons.js?v=4";

const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (t) =>
  String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const J = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MO = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const date = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const iso = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
const auj = () => iso(new Date());
const long = (s) => { const t = date(s); return `${J[t.getDay()]} ${t.getDate()} ${MO[t.getMonth()]}`; };
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : "");
const ecart = (s) => Math.round((date(s) - date(auj())) / 864e5);
const dur = (s) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };
const hms = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
const heures = (h) => `${String(Math.round(h * 10) / 10).replace(".", ",")} h`;
const pl = (n, a, b = a + "s") => `${n} ${n > 1 ? b : a}`;
const barre = (p, nom) => `<div class="barre" role="progressbar" aria-label="${esc(nom)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p)}"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div>`;

const md = (t) => {
  const L = esc(t || "").split("\n"), o = [];
  let l = null, code = null;
  const inl = (x) =>
    x
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|\W)\*(\S[^*]*?)\*(?=\W|$)/g, "$1<em>$2</em>");
  const fin = () => { if (l) { o.push(`</${l}>`); l = null; } };
  for (let i = 0; i < L.length; i++) {
    const x = L[i];
    if (/^```/.test(x.trim())) {
      if (code) { o.push(`<pre><code>${code.join("\n")}</code></pre>`); code = null; }
      else { fin(); code = []; }
      continue;
    }
    if (code) { code.push(x); continue; }
    let m;
    if ((m = x.match(/^#{1,5}\s+(.*)/))) { fin(); o.push(`<h3>${inl(m[1])}</h3>`); }
    else if ((m = x.match(/^\s*&gt;\s*(.*)/))) { fin(); o.push(`<blockquote>${inl(m[1])}</blockquote>`); }
    else if ((m = x.match(/^\s*(?:[-*•])\s+(.*)/))) { if (l !== "ul") { fin(); o.push("<ul>"); l = "ul"; } o.push(`<li>${inl(m[1])}</li>`); }
    else if ((m = x.match(/^\s*(\d+)[.)]\s+(.*)/))) { if (l !== "ol") { fin(); o.push(`<ol start="${m[1]}">`); l = "ol"; } o.push(`<li>${inl(m[2])}</li>`); }
    else if (/^\s*\|.*\|\s*$/.test(x)) {
      fin();
      const r = [];
      while (i < L.length && /^\s*\|/.test(L[i])) r.push(L[i++]);
      i--;
      o.push(`<table>${r.filter((y) => !/^[\s|:-]+$/.test(y)).map((y, k) => `<tr>${y.trim().slice(1, -1).split("|").map((c) => (k ? `<td>${inl(c.trim())}</td>` : `<th>${inl(c.trim())}</th>`)).join("")}</tr>`).join("")}</table>`);
    }
    else if (!x.trim()) fin();
    else { fin(); o.push(`<p>${inl(x)}</p>`); }
  }
  if (code) o.push(`<pre><code>${code.join("\n")}</code></pre>`);
  fin();
  return o.join("");
};

async function api(u, corps, methode) {
  const r = await fetch("/api/" + u, corps === undefined && !methode ? {} : {
    method: methode || "POST",
    headers: { "Content-Type": "application/json" },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  let d = null;
  try { d = await r.json(); } catch { /* empty */ }
  if (!r.ok) throw new Error(typeof d?.detail === "string" ? d.detail : `Erreur ${r.status}`);
  return d;
}

let infoT;
const info = (t, ms = 3600) => { const e = $("#info"); e.textContent = t; e.hidden = false; clearTimeout(infoT); infoT = setTimeout(() => (e.hidden = true), ms); };
const essai = (f) => async (...a) => {
  try { return await f(...a); }
  catch (e) { console.error(e); info(e.message === "Failed to fetch" ? "L’app ne répond plus. Ferme-la et rouvre-la." : e.message, 6500); }
};
const garde = (k, v) => {
  try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); }
  catch { return null; }
};

/* ---------- App State ---------- */
let B, vue = "jour", jour, creneau = 0, mod = null, onglet = "scen", fiche = null;
let sess = null, cartes = null, filtre = "ALL";

const scene = new Scene($("#scene"));
const amb = new AmbianceEngine();
let mus; // lecteur de musique, créé après le premier chargement
const son = {
  feu: 0.30, pluie: 0.0, orage: 0.0, brun: 0.0, gamma: 0.0, musique: 0.35, piste: null,
  ...garde("son"),
};

const M = (c) => B.modules.find((m) => m.code === c);
const nom = (c) => B.noms[c] || M(c)?.name || c;
const exams = () => B.modules.filter((m) => m.exam_date);
const objs = (j) => j.s.flatMap((c, i) => (c.o || []).map((o, k) => ({ id: `${j.d}/${i}/${k}`, o, m: c.g?.[k]?.m || (c.m2 && k ? c.m2 : c.m), d: j.d, i, g: c.g?.[k] })));
const tousObj = () => B.schedule.flatMap(objs);
const fait = (x) => !!B.objectives[x.id]?.done;
const part = (l) => { const n = l.filter(fait).length; return { n, t: l.length, p: l.length ? (100 * n) / l.length : 0 }; };
const retards = () => tousObj().filter((x) => x.d < auj() && !fait(x));
const borne = (d) => (d < B.schedule[0].d ? B.schedule[0].d : d > B.schedule.at(-1).d ? B.schedule.at(-1).d : d);
const J_ = () => B.schedule.find((j) => j.d === jour);
const ligneObj = (x, sous) => `<li><label><input type="checkbox" data-o="${x.id}" ${fait(x) ? "checked" : ""}><span>${esc(x.o)}${sous ? `<small>${x.m}, ${long(x.d)}</small>` : ""}</span></label>${x.g ? `<button class="obj-o" data-obj-o="${x.id}" aria-label="Ouvrir : ${esc(x.o)}">Ouvrir</button>` : ""}</li>`;
const IA = () => B.api_usage.configured;
const sansIA = (t) => `<p class="doux">${t} <button class="lien" data-v="regl">Ajouter une clé DeepSeek</button></p>`;
const charger = async () => { B = await api("bootstrap"); document.title = B.titre; $(".marque").textContent = B.titre; };
const modele = () => B.settings.default_model || "deepseek-chat";
const conf = (nomc, v) => `<div class="choix" data-choix="${nomc}">${[[1, "Pas du tout"], [2, "Un peu"], [3, "Moyen"], [4, "Bien"], [5, "Très bien"]].map(([n, t]) => `<button type="button" data-val="${n}" aria-pressed="${n === v}">${t}</button>`).join("")}</div>`;
const choisi = (n, r = document) => { const b = $(`[data-choix="${n}"] [aria-pressed=true]`, r); return b ? b.dataset.val : null; };
const note = (n) => `<div class="choix" data-choix="${n}"><button type="button" data-val="15" aria-pressed="false">Ratée</button><button type="button" data-val="55" aria-pressed="false">Incomplète</button><button type="button" data-val="90" aria-pressed="false">Juste</button></div>`;

const ATELIER_MODS = new Set(["BIN", "SM", "SM1", "ASD1", "ASDD1"]);

function maintenant(j) {
  if (j.d !== auj()) return 0;
  const n = new Date(), h = n.getHours() + n.getMinutes() / 60;
  const fin = (c, i) => { const m = c.h?.match(/–\s*(\d+)h(\d*)/); return m ? +m[1] + (+m[2] || 0) / 60 : [13, 19, 24][i]; };
  const i = j.s.findIndex((c, k) => fin(c, k) > h);
  return i < 0 ? j.s.length - 1 : i;
}
const matiereDe = (j, i) => { const c = j.s[i]; return c.exam || c.m || j.s.map((x) => x.exam || x.m).find(Boolean); };
const prevu = (c) => B.schedule.flatMap((j) => j.s).reduce((t, x) => t + (!x.min ? 0 : x.m2 ? (x.m === c || x.m2 === c ? x.min / 2 : 0) : x.m === c ? x.min : 0), 0) / 60;
function secMod(c) {
  return Object.entries(B.slot_time).reduce((t, [id, s]) => {
    const [d, k] = id.split("/"), x = B.schedule.find((j) => j.d === d)?.s[k];
    return !x ? t : x.m2 ? t + (x.m === c || x.m2 === c ? s / 2 : 0) : t + (x.m === c ? s : 0);
  }, 0) + B.recent_sessions.filter((s) => !s.slot_id && s.module_code === c).reduce((t, s) => t + s.actual_sec, 0);
}

/* ---------- Navigation & Views ---------- */
function aller(v) {
  vue = v;
  dessiner();
  $("#vue").scrollTop = 0;
  $("#vue").focus({ preventScroll: true });
}

function dessiner() {
  if (!B) return;
  const map = { jour: vJour, plan: vPlan, mat: vMat, cartes: vCartes, prog: vProg, regl: vRegl };
  $("#vue").className = vue === "jour" ? "accueil" : "";
  $$("#haut [data-v]").forEach((b) => (b.dataset.v === vue && !b.classList.contains("marque") ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  $("#ncartes").textContent = B.due_srs_total || "";
  const r = retards().length;
  $("#bcarnet").textContent = r ? `Carnet (${r})` : "Carnet";
  if (vue !== "jour") scene.regler({ voile: vue === "mat" && mod ? 0.65 : 0.72, cote: 0 });
  (map[vue] || vJour)();
}

/* ---------- 1. Aujourd'hui ---------- */
function vJour() {
  const j = J_(), i = B.schedule.indexOf(j), c = j.s[creneau], m = matiereDe(j, creneau), p = part(objs(j)), e = ecart(j.d);
  scene.aller(m);
  scene.regler({ voile: 0, cote: 1, feu: 0.18 + 0.82 * (p.p / 100) });
  const q = e === 0 ? "Aujourd’hui" : e === 1 ? "Demain" : e === -1 ? "Hier" : e > 0 ? `Dans ${e} jours` : `Il y a ${-e} jours`;
  const s = B.slot_time[`${j.d}/${creneau}`];
  const px = exams().find((x) => x.exam_date > auj() || (x.exam_date === auj() && new Date().getHours() * 60 + new Date().getMinutes() < 930));
  const pk = c.m ? B.packs_summary?.[c.m] : null;
  const corps = c.libre
    ? `<h1>${esc(c.libre)}</h1><p class="sous doux">Rien à faire ici. Repos prévu.</p>`
    : c.exam
      ? `<h1>Examen ${c.exam}</h1><p class="sous">${esc(nom(c.exam))}, ${c.h}. Coefficient ${M(c.exam).coef}.</p><div class="rang"><button class="b p" data-mod-sc="${c.exam}">Réviser</button><button class="b" data-mod="${c.exam}">Documents</button></div>`
      : `<h1>${esc(c.t)}</h1><p class="sous">${c.m}${c.m2 ? " et " + c.m2 : ""}, ${c.h}${s >= 60 ? `. Déjà ${dur(s)} de travail` : ""}</p>
         <ul class="obj">${objs(j).filter((x) => x.i === creneau).map((x) => ligneObj(x)).join("")}</ul>
         <div class="rang">
           <button class="b p" data-a="preparer">${sess ? "Nouvelle session" : "Lancer une session"}</button>
           ${c.m ? `<button class="b" data-mod-sc="${c.m}">Étudier</button>` : ""}
           ${c.m ? `<button class="b" data-mod="${c.m}">Documents</button>` : ""}
         </div>`;

  $("#vue").innerHTML = `
    ${px ? `<div class="compte"><strong class="num">J-${ecart(px.exam_date)}</strong>avant l’examen ${px.code}</div>` : ""}
    <div class="hero">
      <div class="quand">
        <button class="fl" data-j="${i - 1}" ${i ? "" : "disabled"} aria-label="Jour précédent">←</button>
        <span>${q === "Aujourd’hui" ? q + ", " + long(j.d) : cap(long(j.d)) + ", " + q.toLowerCase()}</span>
        <button class="fl" data-j="${i + 1}" ${i < B.schedule.length - 1 ? "" : "disabled"} aria-label="Jour suivant">→</button>
        ${jour !== borne(auj()) ? '<button class="lien" data-j="auj">Revenir à aujourd’hui</button>' : ""}
      </div>
      ${corps}
    </div>
    <div class="creneaux">${j.s.map((c, k) => {
      const l = objs(j).filter((x) => x.i === k), pq = part(l);
      return `<button data-c="${k}" aria-pressed="${k === creneau}"><span>${c.h}</span><b>${c.libre ? "Libre" : c.exam ? "Examen " + c.exam : c.m + (c.m2 ? " + " + c.m2 : "")}</b><span>${c.libre ? "Repos" : c.exam ? "Coefficient " + M(c.exam).coef : `${pq.n} sur ${pl(pq.t, "objectif")}`}</span></button>`;
    }).join("")}</div>`;
}

/* ---------- 2. Planning ---------- */
function vPlan() {
  scene.aller(matiereDe(J_(), 0));
  const p = part(tousObj());
  $("#vue").innerHTML = `<div class="page">
    <div class="tete">
      <div><h2>${pl(B.schedule.length, "jour")}, ${pl(exams().length, "examen")}</h2><p>${p.n} objectifs atteints sur ${p.t}. Ouvre un jour pour voir ses créneaux.${B.intro_plan ? "<br>" + B.intro_plan : ""}</p></div>
    </div>
    <div class="cal">${J.map((x) => `<b>${cap(x.slice(0, 3))}</b>`).join("")}${"<i></i>".repeat(date(B.schedule[0].d).getDay())}${B.schedule.map((j) => {
      const x = j.s.find((c) => c.exam)?.exam;
      const ms = [...new Set(j.s.flatMap((c) => [c.m, c.m2]).filter((m) => m && m !== x))];
      const q = part(objs(j));
      return `<button data-jour="${j.d}" class="${j.d === auj() ? "auj" : ""}" style="background-image:url(decors/${x || ms[0] || B.modules[0].code}_s.webp)"><span class="n num">${date(j.d).getDate()}</span>${x ? `<span class="x">Examen ${x}</span>` : ""}<span class="m">${ms.join(", ")}</span>${barre(q.p, "Objectifs")}</button>`;
    }).join("")}</div>
  </div>`;
}

/* ---------- 3. Centre d'études (voir etude.js) ---------- */
function vMat() {
  if (mod) return vModule();
  vueCentre();
}

const ouvrirMod = essai(async (c, o = "scen", sujet = null, exo = null) => {
  const [f, parc] = await Promise.all([api("modules/" + c), chargerParcours(c)]);
  aParcours = !!parc; parcours = parc;
  mod = c; onglet = o; vue = "mat"; fiche = f;
  scene.aller(c);
  dessiner();
  $("#vue").scrollTop = 0;
  const sc = sujet && [...(fiche.pack?.scenarios || []), ...(parc?.sujets_plus || [])].find((x) => x.id === sujet);
  if (sc) ouvrirLabo(sc, exo);
});

let parcours = null, aParcours = false; // cette matière a son parcours complet (cours/CODE.json)
const ONG = () => [
  ["scen", "Parcours"], ...(aParcours && parcours?.chapitres ? [["lire", "Cours"]] : []),
  ...(aParcours ? [["examen", "L’examen"]] : []),
  ["fiche", "Fiche de synthèse"],
  ["docs", "Documents"],
  ...(aParcours ? [] : [["videos", "Vidéos"]]),
  ["cours", "Notions", 1],
  ["expliquer", "Expliquer", 1],
  ["tuteur", "Tuteur", 1],
  ...(ATELIER_MODS.has(mod) ? [["atelier", "Calculateurs", 1]] : []),
];

function vModule() {
  if (!fiche) return;
  const m = fiche.module, e = ecart(m.exam_date);
  $("#vue").innerHTML = `<div class="page">
    <div class="tete">
      <div>
        <button class="lien" data-a="matieres">Centre d’études</button>
        <h2 style="margin-top:10px">${esc(nom(mod))}</h2>
        <p>Examen ${long(m.exam_date)}, ${m.exam_time.split(" ")[0]}. ${e > 0 ? `Dans ${pl(e, "jour")}.` : e === 0 ? "C’est aujourd’hui." : "Passé."} Coefficient ${m.coef}.${secMod(mod) >= 60 ? ` Déjà ${dur(secMod(mod))} de travail.` : ""}</p>
      </div>
      <button class="b" data-a="preparer-mod">Lancer une session</button>
    </div>
    ${onglet === "scen" ? enTete() : ""}
    <div class="ong" role="tablist">${ONG().map(([k, t, s2]) => `<button role="tab" data-ong="${k}" class="${s2 ? "second" : ""}" aria-selected="${k === onglet}">${t}</button>`).join("")}</div>
    <div id="ong"></div>
  </div>`;
  ({ scen: oScen, lire: () => vueCours($("#ong")), examen: () => vueExamen($("#ong")), fiche: oFiche, cours: oCours, docs: oDocs, videos: oVideos, tuteur: oTuteur, expliquer: oExpliquer, atelier: oAtelier })[onglet]?.();
}

/* ---------- Module Tab: Parcours & Scénarios ---------- */
function findDocByName(hint) {
  if (!hint || !fiche?.documents?.length) return null;
  const clean = hint.toLowerCase().replace(/\([^)]*\)/g, "").replace(/\.\w+$/, "").replace(/[_\-]+/g, " ").trim();
  if (!clean) return null;
  const exact = fiche.documents.find((d) => d.title.toLowerCase().replace(/[_\-]+/g, " ") === clean);
  return exact || fiche.documents.find((d) => {
    const t = d.title.toLowerCase().replace(/[_\-]+/g, " ");
    return t.includes(clean) || clean.includes(t);
  }) || null;
}

function extractDocPage(hint) {
  const m = String(hint || "").match(/\bp\.\s*(\d+)/i);
  return m ? m[1] : "";
}

function oScen() { vueChemin($("#ong")); }
function oFiche() { vueFiche($("#ong")); }

/* ---------- Module Tab: Notions & Synthèse ---------- */
function oCours() {
  const m = fiche.module;
  $("#ong").innerHTML = `<div style="margin-bottom:18px">${renderModuleFifaBanner(mod, fiche.fifa)}</div><div class="deux">
    <div class="pan">
      <h3>Notions à savoir</h3>
      <p class="doux" style="margin:6px 0 16px">La maîtrise monte quand tu réponds juste, notion par notion.</p>
      <ul class="liste">${fiche.concepts.map((c) => `<li><div class="rang entre"><strong>${esc(c.title)}</strong><span class="num doux">${Math.round(c.mastery)} %</span></div><p style="margin:4px 0 9px">${esc(c.summary)}</p>${barre(c.mastery, "Maîtrise")}</li>`).join("")}</ul>
    </div>
    <div class="pile">
      <div class="pan"><h3>Ta confiance</h3><p class="doux" style="margin:6px 0 12px">Tu te sens prêt à quel point ?</p>${conf("confmod", m.self_confidence)}</div>
      <div class="pan"><h3>Plan de révision</h3><ol class="pas">${m.battle_plan.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></div>
      <div class="pan"><h3>Pièges fréquents</h3><ol class="pas">${m.high_yield_traps.map((x) => `<li>${phrase(x)}</li>`).join("")}</ol></div>
    </div>
  </div>`;
}

/* ---------- Module Tab: Documents & Videos ---------- */
const CAT = { cours: "Cours", fiche: "Fiches et résumés", td: "TD", tp: "TP", exam: "Examens et contrôles", scan: "Scans et images" };
const PHOTO = [".jpg", ".jpeg", ".png", ".webp"];
const listeDocs = (docs) => Object.entries(CAT).map(([k, t]) => {
  const l = docs.filter((d) => d.category === k), im = l.filter((d) => PHOTO.includes(d.ext)), tx = l.filter((d) => !PHOTO.includes(d.ext));
  return l.length ? `<section class="${im.length > 6 ? "tout" : ""}"><h3 style="margin-bottom:8px">${t}</h3>${tx.map((d) => `<button data-doc="${d.id}">${esc(d.title)} <span>${[".pdf", ".pptx"].includes(d.ext) ? pl(d.pages, "page") : d.ext.slice(1).toUpperCase()}</span></button>`).join("")}${im.length ? `<div class="photos">${im.map((d) => `<button data-doc="${d.id}" title="${esc(d.title)}"><img loading="lazy" alt="${esc(d.title)}" src="/api/files/${d.id}/vignette"></button>`).join("")}</div>` : ""}</section>` : "";
}).join("");

function oDocs() {
  $("#ong").innerHTML = `<div class="pan"><label class="c" style="margin-bottom:20px">Chercher un document<input type="text" id="cherche" placeholder="Titre du document"></label><div class="docs">${listeDocs(fiche.documents) || "<p>Aucun document pour cette matière.</p>"}</div></div>`;
  $("#cherche").oninput = (e) => {
    const q = e.target.value.toLowerCase();
    $(".docs").innerHTML = listeDocs(fiche.documents.filter((d) => d.title.toLowerCase().includes(q))) || "<p>Aucun document ne correspond.</p>";
  };
}

function oVideos() {
  $("#ong").innerHTML = fiche.videos.length
    ? `<div class="vids">${fiche.videos.map((v) => `<button data-video="${v.id}"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(v.video_id)}/mqdefault.jpg"><strong>${esc(v.title)}</strong><br><span class="doux">${esc(v.channel)}, ${hms(v.duration)}${v.watched ? " · vue" : ""}</span></button>`).join("")}</div>`
    : `<div class="pan">Aucune vidéo pour cette matière.</div>`;
}

/* ---------- Module Tab: Tuteur IA & Feynman ---------- */
const bulle = (x) => (x.role === "user"
  ? `<div class="moi">${esc(x.content)}</div>`
  : `<div class="lui md">${md(x.content)}${x.sources?.length ? `<p class="doux">Sources : ${x.sources.map((s) => `<button class="lien" data-doc="${s.doc_id}" data-page="${s.page}">${esc(s.title)}, p. ${s.page}</button>`).join(" ; ")}</p>` : ""}</div>`);

function oTuteur() {
  const h = fiche.tutor_history;
  $("#ong").innerHTML = `<div class="pan pile">
    <div class="chat" id="chat">${h.length ? h.map(bulle).join("") : `<p class="doux">Pose une question sur ${mod}. Le tuteur répond à partir de tes propres cours et cite ses sources.</p>`}</div>
    ${IA() ? `<form id="fchat" class="pile" style="gap:12px"><textarea name="q" style="min-height:76px" aria-label="Ta question" placeholder="Explique-moi, compare, corrige ma démarche…" required></textarea><div class="rang"><button class="b p">Envoyer</button>${h.length ? '<button type="button" class="b" data-a="viderchat">Effacer</button>' : ""}</div></form>` : sansIA("Le tuteur IA a besoin d’une clé DeepSeek.")}
  </div>`;
  $("#chat").scrollTop = 1e9;
  $("#fchat")?.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.requestSubmit(); } });
  $("#fchat")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget, q = f.q.value.trim(), ici = mod;
    if (!q) return;
    const c = $("#chat"), F = fiche;
    if (!F.tutor_history.length) c.innerHTML = "";
    F.tutor_history.push({ role: "user", content: q });
    c.insertAdjacentHTML("beforeend", bulle({ role: "user", content: q }) + '<p class="doux" id="att">Le tuteur lit tes cours…</p>');
    c.scrollTop = 1e9;
    f.q.value = "";
    $(".b.p", f).disabled = true;
    try {
      const r = await api(`tutor/${ici}/chat`, { message: q, model: modele() });
      F.tutor_history.push({ role: "assistant", content: r.reply, sources: r.sources });
      if (fiche === F && onglet === "tuteur") { $("#att").outerHTML = bulle({ content: r.reply, sources: r.sources }); c.scrollTop = 1e9; }
    } catch (x) {
      F.tutor_history.pop();
      if ($("#att")) $("#att").textContent = x.message;
      f.q.value = q;
    }
    $(".b.p", f).disabled = false;
  });
}

function oExpliquer() {
  $("#ong").innerHTML = `<form class="pan pile" id="fexp">
    <p>Choisis une notion et explique-la avec tes mots, sans regarder le cours (méthode Feynman).</p>
    <label class="c">Notion<select name="c">${fiche.concepts.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join("")}</select></label>
    <div><p style="font-weight:600;margin-bottom:8px">Avant de commencer, tu penses la connaître ?</p>${conf("confexp", 3)}</div>
    <label class="c">Ton explication<textarea name="t" required style="min-height:170px"></textarea></label>
    <div><button class="b p">${IA() ? "Faire corriger" : "Comparer avec la synthèse"}</button></div>
    <div id="rexp"></div>
  </form>`;
  $("#fexp").onsubmit = essai(async (e) => {
    e.preventDefault();
    const f = e.target, c = fiche.concepts.find((x) => x.id === f.c.value), b = $(".b.p", f), R = $("#rexp");
    if (!IA()) {
      R.innerHTML = `<h3>Ce que dit la synthèse</h3><p style="margin:8px 0 16px">${esc(c.summary)}</p><p style="font-weight:600;margin-bottom:8px">Ta réponse était</p>${note("autoexp")}`;
      $("#rexp .choix").onclick = essai(async (ev) => {
        const v = ev.target.dataset.val;
        if (!v) return;
        c.mastery = c.mastery * 0.6 + v * 0.4;
        await api("concepts/update", { concept_id: c.id, mastery: c.mastery });
        info("C’est noté.");
        vModule();
      });
      return;
    }
    b.disabled = true; b.textContent = "Correction en cours…";
    try {
      const r = await api("feynman/evaluate", { module_code: mod, concept_id: c.id, concept_title: c.title, explanation: f.t.value, confidence_before: +choisi("confexp", f), model: modele() });
      c.mastery = Math.max(c.mastery, r.overall_score);
      R.innerHTML = `<h3>${Math.round(r.overall_score)} sur 100</h3><div class="md" style="margin-top:12px">${r.strengths?.length ? `<p><strong>Ce qui est juste</strong></p><ul>${r.strengths.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}${r.missing_points?.length ? `<p><strong>Ce qui manque</strong></p><ul>${r.missing_points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}<p><strong>Une bonne réponse</strong></p>${md(r.correction_express || "")}</div>`;
    } finally { b.disabled = false; b.textContent = "Faire corriger"; }
  });
}

/* ---------- Atelier de calcul (voir atelier.js) ---------- */
const oAtelier = () => atelier($("#ong"), mod);

/* ---------- 5. Cartes FSRS ---------- */
const chargerCartes = essai(async () => {
  const r = await api("srs/due?limit=60&module_code=" + filtre);
  cartes = { l: r.cards, total: r.total_cards, vu: 0, tourne: false };
  if (vue === "cartes") vCartes();
});

function vCartes() {
  if (!cartes) { $("#vue").innerHTML = ""; return chargerCartes(); }
  const c = cartes.l[0];
  if (c) scene.aller(c.module_code);
  scene.regler({ voile: 0.45 });
  $("#vue").innerHTML = `<div class="page">
    <div class="tete">
      <div><h2>Cartes</h2><p>${cartes.l.length ? `${pl(cartes.l.length, "carte")} à revoir, l’examen le plus proche d’abord.` : `${cartes.total} cartes en tout.`}</p></div>
      <div class="rang">
        <select id="filtre" aria-label="Matière" style="width:auto"><option value="ALL">Toutes les matières</option>${exams().map((m) => `<option ${filtre === m.code ? "selected" : ""}>${m.code}</option>`).join("")}</select>
        <button class="b" data-a="nouvcarte">Nouvelle carte</button>
      </div>
    </div>
    ${c ? `<div class="pan carte"><p class="doux">${c.module_code}</p><p class="q">${esc(c.front).replace(/`([^`]+)`/g, "<code>$1</code>")}</p>${cartes.tourne ? `<div class="rep md">${md(c.back)}</div><div class="bas choix"><button data-note="1">1 · Oubliée</button><button data-note="2">2 · Difficile</button><button data-note="3">3 · Sue</button><button data-note="4">4 · Facile</button></div>` : `<div class="bas"><button class="b p" data-a="tourner">Voir la réponse</button></div>`}</div>`
        : `<div class="pan carte"><p class="q">${cartes.vu ? "C’est fini pour maintenant." : "Aucune carte à revoir."}</p><p class="doux">Les cartes reviennent avant l’examen. Chaque exercice raté crée automatiquement sa carte.</p></div>`}
  </div>`;
  $("#filtre").onchange = (e) => { filtre = e.target.value; cartes = null; vCartes(); };
}

const noterCarte = essai(async (n) => {
  const c = cartes.l.shift();
  cartes.vu++;
  cartes.tourne = false;
  try { await api("srs/review", { card_id: c.id, rating: n }); B.due_srs_total = Math.max(0, B.due_srs_total - 1); }
  catch (e) { cartes.l.unshift(c); throw e; }
  finally { dessiner(); }
});

/* ---------- 6. Profil FIFA & Performance Dashboard ---------- */
function vProg() {
  const r = B.rpg, fifa = B.fifa;
  const cal = B.calibration;
  const g = cal.length ? cal.reduce((t, c) => t + c.predicted_conf * 20 - c.actual_score, 0) / cal.length : 0;
  const S = B.recent_sessions.filter((s) => s.ended_at && s.actual_sec > 30);
  const tot = Object.values(B.slot_time).reduce((a, b) => a + b, 0) + B.recent_sessions.filter((s) => !s.slot_id).reduce((a, s) => a + s.actual_sec, 0);

  $("#vue").innerHTML = `<div class="page">
    <div class="tete">
      <div><h2>Profil FIFA & Performance</h2><p>Note globale OVR, hexagones 6 axes par matière et progression vers les examens.</p></div>
      <button class="b" data-a="reloadpacks">Actualiser</button>
    </div>

    ${renderGlobalFifaHero(fifa, r, dur(tot))}

    <div style="margin-bottom:24px">
      <div class="rang entre" style="margin-bottom:14px">
        <h3>Radars FIFA par module (8 matières)</h3>
        <span class="doux">Clique sur un module pour travailler son axe le plus faible</span>
      </div>
      <div class="fifa-grid">
        ${exams().map((m) => {
          const e = ecart(m.exam_date);
          const lbl = e > 0 ? `J-${e}` : e === 0 ? "Aujourd’hui" : "Passé";
          return renderModuleFifaCard(m.code, nom(m.code), lbl, fifa.modules[m.code]);
        }).join("")}
      </div>
    </div>

    <div class="deux">
      <div class="pile">
        <div class="pan">
          <h3 style="margin-bottom:12px">Évolution Focus vs Vérification</h3>
          ${renderTrendChart(fifa.trend)}
        </div>
        <div class="pan">
          <h3 style="margin-bottom:14px">Heures par matière</h3>
          <ul class="liste">${exams().map((m) => {
            const s = secMod(m.code), h = prevu(m.code);
            return `<li><div class="rang entre" style="margin-bottom:6px"><strong>${m.code}</strong><span class="num doux">${dur(s)} sur ${heures(h)}</span></div>${barre(s / 36 / h, "Heures " + m.code)}</li>`;
          }).join("")}</ul>
        </div>
      </div>

      <div class="pile">
        <div class="pan">
          <h3 style="margin-bottom:14px">Quêtes du jour</h3>
          <ul class="liste">${r.daily_quests.map((q) => `<li><div class="rang entre" style="margin-bottom:6px"><span>${esc(q.title)}</span><span class="num doux">${Math.min(q.current, q.target)}/${q.target}</span></div>${barre((100 * q.current) / q.target, q.title)}</li>`).join("")}</ul>
        </div>
        <div class="pan">
          <h3>Calibration Confiance vs Réel</h3>
          <p style="margin-top:8px">${!cal.length ? "Après quelques sessions ou Feynman vérifiés, tu verras ici si tu te surestimes." : Math.abs(g) < 10 ? "Ta confiance correspond à tes vrais résultats." : g > 0 ? `Attention : tu te surestimes d’environ ${Math.round(g)} points sur 100. Refais les exercices sans regarder la solution.` : `Tu te sous-estimes d’environ ${Math.round(-g)} points sur 100. Tu es plus prêt que tu ne le crois.`}</p>
        </div>
        <div class="pan">
          <h3 style="margin-bottom:12px">Dernières sessions</h3>
          <ul class="liste">${S.slice(0, 7).map((s) => `<li><strong>${s.module_code}, ${dur(s.actual_sec)}</strong><p>${cap(long(s.started_at.slice(0, 10)))} · Focus ${Math.round(s.focus_score)} %${s.ai_score != null ? ` · Vérif ${Math.round(s.ai_score)} %` : ""}</p></li>`).join("") || "<li>Aucune session pour l’instant.</li>"}</ul>
        </div>
      </div>
    </div>
  </div>`;
}

/* ---------- 7. Réglages (DeepSeek + Focus v2 Whitelist) ---------- */
const STR = [
  ["coop", "Étude", "Conseillé : Discord, assistants et outils d’étude autorisés. Rien n’est bloqué."],
  ["balanced", "Équilibré", "Compte les distractions en douceur sans jamais reprendre le contrôle de la fenêtre."],
  ["hardcore", "Strict", "Ramène Braise au premier plan si une distraction blacklistée reste ouverte > 3 s."],
];
const DISP = [
  ["pill", "Pilule en haut de l’écran", "Une pilule flottante dédiée reste au-dessus de tous tes écrans (Discord, chat IA, PDFs…) avec panneau dépliable."],
  ["libre", "Petit chrono dans Braise", "Chrono discret dans Braise uniquement, sans pilule flottante au-dessus de l’écran."],
  ["sanctuaire", "Grand chrono", "Plein écran avec le feu et le temps en très grand."],
];

function vRegl() {
  const u = B.api_usage, s = B.settings;
  let extra = [], wl = [];
  try { extra = JSON.parse(s.extra_distractions || "[]"); } catch { /* empty */ }
  try { wl = JSON.parse(s.custom_whitelist || "[]"); } catch { /* empty */ }
  const curStr = s.strictness === "chill" ? "coop" : (s.strictness || "coop");
  const curDisp = s.focus_display_mode === "hud" ? "pill" : (s.focus_display_mode || "pill");
  const allowDiscord = s.allow_discord !== "0";
  const allowAi = s.allow_ai_chats !== "0";

  $("#vue").innerHTML = `<div class="page">
    <div class="tete"><h2>Réglages</h2></div>
    <div class="deux">
      <form class="pan pile" id="ffo">
        <div><h3>Suivi de la concentration</h3><p class="doux" style="margin-top:4px">Choisis ce qui compte comme du travail pendant une session.</p></div>
        <div>
          <p style="font-weight:600;margin-bottom:8px">Mode d’affichage par défaut en session</p>
          <div class="pile" style="gap:8px">${DISP.map(([k, t, d]) => `<label style="display:grid;grid-template-columns:20px 1fr;gap:10px;cursor:pointer"><input type="radio" name="dm" value="${k}" ${curDisp === k ? "checked" : ""} style="accent-color:var(--feu);width:18px;height:18px"><span><strong>${t}</strong><br><span class="doux" style="font-size:13.5px">${d}</span></span></label>`).join("")}</div>
        </div>
        <div>
          <p style="font-weight:600;margin-bottom:8px">Profil de suivi</p>
          <div class="pile" style="gap:8px">${STR.map(([k, t, d]) => `<label style="display:grid;grid-template-columns:20px 1fr;gap:10px;cursor:pointer"><input type="radio" name="s" value="${k}" ${curStr === k ? "checked" : ""} style="accent-color:var(--feu);width:18px;height:18px"><span><strong>${t}</strong><br><span class="doux" style="font-size:13.5px">${d}</span></span></label>`).join("")}</div>
        </div>
        <label class="toggle-row"><span><strong>Autoriser Discord</strong><br><span class="doux" style="font-size:13px">Compte comme travail (salon vocal / entraide révisions).</span></span><input type="checkbox" name="disc" ${allowDiscord ? "checked" : ""}></label>
        <label class="toggle-row"><span><strong>Autoriser les chats IA</strong><br><span class="doux" style="font-size:13px">Claude, ChatGPT, DeepSeek, Gemini, T3 Code, NotebookLM.</span></span><input type="checkbox" name="ai" ${allowAi ? "checked" : ""}></label>
        <label class="c">Whitelist personnalisée<span>Noms d’apps ou mots de titres toujours autorisés (séparés par virgules).</span><input type="text" name="wl" value="${esc(wl.join(", "))}" placeholder="spotify, anki, notion"></label>
        <label class="c">Distractions supplémentaires<span>Mots du titre de fenêtre à pénaliser (séparés par virgules).</span><input type="text" name="x" value="${esc(extra.join(", "))}" placeholder="anime, vinted, manga"></label>
        <div><button class="b p">Enregistrer les réglages Focus</button></div>
      </form>

      <div class="pile">
        <form class="pan pile" id="fia">
          <div><h3>Tuteur et corrections DeepSeek</h3><p class="doux" style="margin-top:4px">${u.configured ? `Clé active · ${u.spent_usd.toFixed(3).replace(".", ",")} $ / ${u.budget_usd.toFixed(2).replace(".", ",")} $.` : "Sans clé, tous les exercices, corrigés, cartes et calculateurs marchent 100 % offline."}</p></div>
          <label class="c">Clé DeepSeek<span>Reste stockée uniquement sur ton PC dans <code>vault/.env</code>.</span><input type="password" name="k" autocomplete="off" placeholder="${u.configured ? "Remplacer la clé" : "sk-…"}"></label>
          <label class="c">Plafond budget ($)<input type="number" name="b" min="0" step="0.5" value="${u.budget_usd}"></label>
          <label class="c">Modèle<select name="m"><option value="deepseek-chat">DeepSeek V3, rapide et économique</option><option value="deepseek-reasoner" ${s.default_model === "deepseek-reasoner" ? "selected" : ""}>DeepSeek R1, plus lent et plus précis</option></select></label>
          <div><button class="b p">Enregistrer DeepSeek</button></div>
        </form>

        <div class="pan pile">
          <h3>Documents et exercices</h3>
          <p class="doux">Dossier des exercices : <code>${esc(B.scenarios_dir)}</code></p>
          <div class="rang">
            <button class="b" data-a="reloadpacks">Recharger les exercices</button>
            <button class="b" data-a="openscendir">Ouvrir dossier scenarios</button>
            <button class="b" data-a="reindex">Relire les cours</button>
          </div>
        </div>
      </div>
    </div>
  </div>`;

  $("#fia").onsubmit = essai(async (e) => {
    e.preventDefault();
    const f = e.target;
    const r = await api("settings/deepseek", { api_key: f.k.value.trim() || null, budget_usd: Math.max(0, +f.b.value || 0), default_model: f.m.value });
    f.k.value = "";
    await charger();
    dessiner();
    info(r.balance && !r.balance.ok ? "Clé enregistrée, mais DeepSeek la refuse. Vérifie-la." : "DeepSeek enregistré.");
  });
  $("#ffo").onsubmit = essai(async (e) => {
    e.preventDefault();
    const f = e.target;
    await api("settings/deepseek", {
      strictness: f.s.value,
      focus_display_mode: f.dm.value,
      allow_discord: f.disc.checked,
      allow_ai_chats: f.ai.checked,
      custom_whitelist: f.wl.value.split(",").map((x) => x.trim()).filter(Boolean),
      extra_distractions: f.x.value.split(",").map((x) => x.trim()).filter(Boolean),
    });
    await charger();
    dessiner();
    info("Réglages Focus v2 enregistrés.");
  });
}

/* ---------- Focus v2 Session (Libre Dock / Mini-HUD / Sanctuaire) ---------- */
function dialogue(html, large) {
  const d = document.createElement("dialog");
  if (large) d.className = "large";
  d.innerHTML = html;
  document.body.append(d);
  d.addEventListener("close", () => d.remove());
  d.showModal();
  return d;
}

function preparer(c) {
  const curStr = B.settings.strictness === "chill" ? "coop" : (B.settings.strictness || "coop");
  const curDisp = B.settings.focus_display_mode === "hud" ? "pill" : (B.settings.focus_display_mode || "pill");
  const allowDisc = B.settings.allow_discord !== "0";
  const allowAi = B.settings.allow_ai_chats !== "0";

  const d = dialogue(`<form class="pile" method="dialog">
    <div><h2>${esc(c.t)}</h2><p class="doux" style="margin-top:4px">${c.m}</p></div>
    <div>
      <p style="font-weight:600;margin-bottom:8px">Durée</p>
      <div class="choix" data-choix="min">${[25, 50, 90].map((n) => `<button type="button" data-val="${n}" aria-pressed="${n === (c.chrono || 50)}">${n} min</button>`).join("")}</div>
    </div>
    <div>
      <p style="font-weight:600;margin-bottom:8px">Affichage de la session</p>
      <div class="choix" data-choix="disp">${DISP.map(([k, t]) => `<button type="button" data-val="${k}" aria-pressed="${k === curDisp}">${t}</button>`).join("")}</div>
      <p class="doux" id="dispd" style="margin-top:7px;font-size:13.5px"></p>
    </div>
    <div>
      <p style="font-weight:600;margin-bottom:8px">Profil de suivi</p>
      <div class="choix" data-choix="str">${STR.map(([k, t]) => `<button type="button" data-val="${k}" aria-pressed="${k === curStr}">${t}</button>`).join("")}</div>
    </div>
    <div class="deux-eq" style="gap:10px">
      <label class="toggle-row" style="padding:8px 12px"><span>Autoriser Discord</span><input type="checkbox" id="pdisc" ${allowDisc ? "checked" : ""}></label>
      <label class="toggle-row" style="padding:8px 12px"><span>Autoriser Chats IA</span><input type="checkbox" id="pai" ${allowAi ? "checked" : ""}></label>
    </div>
    <div><p style="font-weight:600;margin-bottom:8px">Confiance avant la session</p>${conf("av", 3)}</div>
    <div class="rang"><button type="button" class="b p" id="go">Allumer le feu</button><button class="b">Annuler</button></div>
  </form>`);

  const maj = () => {
    const k = choisi("disp", d);
    $("#dispd", d).textContent = DISP.find((x) => x[0] === k)?.[2] || "";
  };
  maj();
  d.addEventListener("click", () => setTimeout(maj));
  $("#go", d).onclick = essai(async () => {
    $("#go", d).disabled = true;
    try {
      const av = +choisi("av", d);
      const disp = choisi("disp", d) || "pill";
      const r = await api("focus/start", {
        slot_id: c.id,
        module_code: c.m,
        title: c.t,
        planned_min: +choisi("min", d),
        strictness: choisi("str", d),
        display_mode: disp,
        allow_discord: $("#pdisc", d).checked,
        allow_ai_chats: $("#pai", d).checked,
        objectives: c.o || [],
        confidence_before: av,
      });
      garde("sess", { id: r.session_id, av, o: c.o || [], slot: c.id });
      d.close();
      entrer(r.focus);
      bip("mission");
      if (enPlein() && disp !== "sanctuaire") { document.body.classList.remove("plein"); await plein(true); }
      amb.applyAll(son);
    } finally {
      if (d.isConnected) $("#go", d).disabled = false;
    }
  });
}

function appliquerModeSessionUI(mode) {
  document.body.classList.remove("en-sanctuaire", "mode-hud", "has-dock", "repos");
  $("#session").hidden = true;
  $("#hud").hidden = true;
  $("#dock-session").hidden = true;
  if (!sess) return;

  if (mode === "sanctuaire") {
    document.body.classList.add("en-sanctuaire");
    $("#session").hidden = false;
    scene.aller(sess.module_code);
    scene.regler({ voile: 0, cote: 0.72 });
    bouger();
  } else {
    document.body.classList.add("has-dock");
    $("#dock-session").hidden = false;
  }
}

function entrer(f) {
  const g = garde("sess");
  sess = { ...f, av: 3, o: [], ...(g && g.id === f.session_id ? { av: g.av, o: g.o } : {}), sonne: f.elapsed_sec >= f.planned_sec };
  const [d, i] = (f.slot_id || "").split("/"), j = B.schedule.find((x) => x.d === d);
  sess.l = j ? objs(j).filter((x) => x.i === +i) : [];

  // Build Sanctuaire overlay DOM
  $("#session").innerHTML = `
    <p class="titre efface">${f.module_code}, ${esc(f.title)}</p>
    <div class="temps" role="timer" id="st"></div>
    <p class="etat" id="se" role="status"></p>
    ${sess.l.length ? `<ul class="obj efface">${sess.l.map((x) => ligneObj(x)).join("")}</ul>` : ""}
    <div class="rang efface">
      <button class="b p" data-a="finir">Terminer</button>
      <button class="b" data-a="pause" id="sp">Pause</button>
      <button class="b" data-fmode="pill">Pilule en haut</button>
      <button class="b" data-fmode="libre">Revenir à l’app</button>
      <button class="b" data-a="docsess">Mes cours</button>
      <button class="b" data-a="tutorsess">Tuteur IA</button>
      <button class="b" data-a="son">Ambiance</button>
    </div>`;

  // Build Live Free Dock DOM (stays inside main Braise window alongside the floating pill)
  $("#dock-session").innerHTML = `
    <span class="dock-dot" id="ddot"></span>
    <strong class="dock-time num" id="dtime" title="Réduire ou agrandir"></strong>
    <div class="dock-info"><strong id="dmod">${esc(f.module_code)}</strong> · <span class="doux" id="dstat">Focus 100 %</span></div>
    <button class="b pt" data-a="pause" id="dpause">Pause</button>
    <button class="b pt" id="dpill" data-fmode="pill" title="Afficher/Masquer la pilule en haut de l'écran">Pilule</button>
    <button class="b pt" data-fmode="sanctuaire" title="Plein écran avec le temps en très grand">Grand chrono</button>
    <button class="b pt" data-a="son">Son</button>
    <button class="b p pt" data-a="finir">Terminer</button>`;

  appliquerModeSessionUI(f.display_mode || "pill");
  peindre(f);
  clearInterval(sess.i);
  sess.i = setInterval(suivre, 1000);
}

const changerModeSession = essai(async (mode) => {
  if (!sess) return;
  const r = await api("focus/mode", { display_mode: mode });
  sess.display_mode = mode;
  appliquerModeSessionUI(mode);
  peindre(r.focus);
});

const suivre = async () => {
  if (!sess || sess.verif) return;
  try {
    const f = await api("focus/status");
    if (!sess || sess.verif) return;
    if (!f.active) { sortir(); return info("La session a été arrêtée."); }
    peindre(f);
  } catch (e) { console.error(e); }
};

function peindre(f) {
  const prevMode = sess.display_mode;
  Object.assign(sess, f);
  if (f.display_mode && f.display_mode !== prevMode) {
    appliquerModeSessionUI(f.display_mode);
  }
  const r = f.planned_sec - f.elapsed_sec;
  const dis = !f.paused && f.current_status === "distraction";
  if (dis !== !!sess.repere) { sess.repere = dis; bip(dis ? "alerte" : "calme"); }
  const timeStr = r > 0 ? hms(r) : "+" + hms(-r);
  const appLabel = f.current_status === "focused" ? "Braise" : cap((f.current_app || "").replace(".exe", ""));
  const dotCls = dis ? "distraction" : f.current_status === "neutral" ? "neutral" : "";
  const focPct = Math.round(f.focus_score);

  // Update Sanctuaire
  if ($("#st")) $("#st").textContent = timeStr;
  if ($("#se")) {
    const e = $("#se");
    e.classList.toggle("alerte", dis);
    const t = f.paused ? "En pause" : dis ? `Distraction (${appLabel}). Le feu baisse.` : r <= 0 ? "Temps écoulé. Termine quand tu veux." : `Focus ${focPct} % · Actif : ${appLabel}`;
    if (e.textContent !== t) e.textContent = t;
  }
  if ($("#sp")) $("#sp").textContent = f.paused ? "Reprendre" : "Pause";

  // Update Dock
  if ($("#dtime")) $("#dtime").textContent = timeStr;
  if ($("#dstat")) $("#dstat").textContent = f.paused ? "En pause" : `Focus ${focPct} % · ${appLabel}`;
  if ($("#ddot")) $("#ddot").className = "dock-dot " + dotCls;
  if ($("#dpause")) $("#dpause").textContent = f.paused ? "Reprendre" : "Pause";
  if ($("#dpill")) {
    const isPill = f.display_mode === "pill";
    $("#dpill").dataset.fmode = isPill ? "libre" : "pill";
    $("#dpill").textContent = isPill ? "Masquer pilule" : "Pilule en haut";
  }

  scene.regler({
    feu: f.paused ? 0.22 : (0.34 + 0.66 * Math.min(1, f.elapsed_sec / f.planned_sec)) * (dis ? 0.3 : 0.4 + 0.6 * (f.focus_score / 100)),
  });
  if (r <= 0 && !sess.sonne) {
    sess.sonne = true;
    amb.cloche();
    document.body.classList.remove("repos");
  }
}

function sortir() {
  if (sess) clearInterval(sess.i);
  sess = null;
  localStorage.removeItem("sess");
  document.body.classList.remove("en-sanctuaire", "mode-hud", "has-dock", "repos");
  $("#session").hidden = true; $("#session").innerHTML = "";
  $("#dock-session").hidden = true; $("#dock-session").innerHTML = "";
  $("#hud").hidden = true; $("#hud").innerHTML = "";
  charger().then(dessiner);
}

let rt;
function bouger() {
  document.body.classList.remove("repos");
  clearTimeout(rt);
  if (sess && sess.display_mode === "sanctuaire") {
    rt = setTimeout(() => {
      if (sess && sess.display_mode === "sanctuaire" && !sess.paused && !sess.verif && $("#lecteur").hidden && $("#tiroir").hidden && !$("dialog")) {
        document.body.classList.add("repos");
      }
    }, 4500);
  }
}

const finir = essai(async () => {
  if (sess.display_mode === "pill" || sess.display_mode === "hud") {
    await changerModeSession("libre");
  }
  if (sess.elapsed_sec < 60) {
    const d = dialogue(`<form method="dialog" class="pile"><h2>Arrêter déjà ?</h2><p>La session a commencé il y a moins d’une minute.</p><div class="rang"><button class="b p" value="non">Continuer</button><button class="b" value="oui">Arrêter</button></div></form>`);
    d.addEventListener("close", essai(async () => {
      if (d.returnValue === "oui") { await api("focus/abort?session_id=" + sess.session_id, undefined, "POST"); sortir(); }
    }));
    return;
  }
  sess.verif = true;
  const s = sess;
  const d = dialogue(`<div class="pile"><h2>Trois questions avant de partir</h2><p class="doux">Préparation à partir de tes cours…</p></div>`, true);
  d.addEventListener("cancel", (e) => e.preventDefault());
  let v;
  try {
    v = await api("focus/verify/start", { session_id: s.session_id, module_code: s.module_code, slot_title: s.title, objectives: s.o, model: modele() });
  } catch (e) { s.verif = false; d.close(); throw e; }

  const Q = v.questions, auto = !!v.offline_fallback, R = Q.map(() => "");
  const pied = (p) => `<div class="rang"><button type="button" class="b p" id="v1">${p}</button><button type="button" class="b" id="v2">Reprendre la session</button><button type="button" class="lien" id="v3">Terminer sans vérifier</button></div>`;
  const reprendre = essai(async () => { const f = await api("focus/status"); if (f.paused) await api("focus/pause", undefined, "POST"); s.verif = false; d.close(); bouger(); });
  const sans = essai(async () => { await api("focus/abort?session_id=" + s.session_id, undefined, "POST"); d.close(); info(`${dur(s.elapsed_sec)} de travail enregistrées.`); sortir(); });
  if (!Q.length) return sans();

  const poser = () => {
    d.innerHTML = `<div class="pile"><div><h2>${Q.length === 3 ? "Trois questions" : pl(Q.length, "question")} avant de partir</h2><p class="doux" style="margin-top:4px">Réponds de mémoire pour verrouiller la mémorisation.</p></div>${Q.map((q, i) => `<label class="c">${esc(q.prompt)}<textarea data-r="${i}">${esc(R[i])}</textarea></label>`).join("")}${pied(auto ? "Voir les points attendus" : "Faire corriger")}</div>`;
    $$("[data-r]", d).forEach((t) => (t.oninput = () => (R[t.dataset.r] = t.value)));
    $("#v2", d).onclick = reprendre;
    $("#v3", d).onclick = sans;
    $("#v1", d).onclick = auto ? comparer : essai(() => rendre());
  };
  const comparer = () => {
    d.innerHTML = `<div class="pile"><div><h2>Compare et note-toi</h2><p class="doux" style="margin-top:4px">Une réponse ratée devient automatiquement une carte à revoir.</p></div>${Q.map((q, i) => `<div><strong>${esc(q.prompt)}</strong><p style="margin:6px 0" class="doux">Ta réponse : ${esc(R[i]) || "vide"}</p><p style="margin-bottom:10px">Attendu : ${esc((q.key_points || []).join(" "))}</p>${note("n" + i)}</div>`).join("")}${pied("Valider")}</div>`;
    $("#v2", d).onclick = reprendre;
    $("#v3", d).onclick = sans;
    $("#v1", d).onclick = essai(() => { const n = Q.map((_, i) => choisi("n" + i, d)); if (n.includes(null)) throw new Error("Note chaque réponse."); return rendre(n.map(Number)); });
  };
  const rendre = async (notes) => {
    const b = $("#v1", d);
    b.disabled = true; b.textContent = notes ? "Enregistrement…" : "Correction en cours…";
    try {
      const r = await api("focus/verify/submit", {
        session_id: s.session_id, module_code: s.module_code, slot_id: s.slot_id, slot_title: s.title,
        questions: Q, answers: R, confidence_before: s.av, objective_ids: s.l.filter(fait).map((x) => x.id),
        self_scores: notes || null, model: modele(),
      });
      const g = r.graded;
      scene.regler({ feu: 0.35 + 0.65 * (g.ai_score / 100) });
      if (r.passed) amb.cloche();
      d.innerHTML = `<div class="pile"><div><h2>${r.passed ? "Session réussie" : "À revoir"}</h2><p style="margin-top:6px">${esc(g.verdict_system) || (r.passed ? "Solide. Ton profil FIFA progresse." : "Le temps compte quand même. Des cartes ont été créées pour tes lacunes.")}</p></div><table><tr><th>Travail</th><th>Focus</th><th>Réponses</th><th>XP</th></tr><tr class="num"><td>${dur(r.focus_summary.elapsed_sec)}</td><td>${Math.round(r.focus_summary.focus_score)} %</td><td>${Math.round(g.ai_score)} %</td><td>+${r.xp.xp_awarded}</td></tr></table>${(g.per_question || []).some((q) => q.feedback) ? `<ul class="liste">${g.per_question.map((q) => `<li><strong>Question ${q.num} : ${Math.round(q.score)} %</strong><p>${esc(q.feedback)}</p>${q.model_answer ? `<p style="color:inherit;margin-top:6px">${esc(q.model_answer)}</p>` : ""}</li>`).join("")}</ul>` : ""}${r.auto_flashcards_created ? `<p>${pl(r.auto_flashcards_created, "carte ajoutée", "cartes ajoutées")}.</p>` : ""}${r.xp.leveled_up ? `<p><strong>Niveau ${r.xp.level} : ${esc(r.xp.rank_title)}</strong></p>` : ""}<div><button class="b p" id="v4">Fermer</button></div></div>`;
      d.addEventListener("close", () => { cartes = null; sortir(); });
      $("#v4", d).onclick = () => d.close();
    } catch (e) { b.disabled = false; b.textContent = notes ? "Valider" : "Réessayer"; throw e; }
  };
  poser();
});

/* ---------- Tiroirs (Carnet, Ambiance 6 canaux, Tuteur contextuel), Lecteur ---------- */
const tiroir = (n, h) => {
  const t = $("#tiroir");
  if (t.dataset.n === n && !t.hidden) return fermerTiroir();
  t.dataset.n = n; t.innerHTML = h; t.hidden = false; return t;
};
const fermerTiroir = () => { if ($("#tiroir").dataset.n.startsWith("tuteur") && !$("#tiroir").hidden) bip("raccroche"); $("#tiroir").hidden = true; $("#tiroir").dataset.n = ""; };
const titreT = (t) => `<div class="rang entre"><h3>${t}</h3><button class="lien" data-a="fermert">Fermer</button></div>`;

let nt;
function carnet() {
  const r = retards();
  const t = tiroir("carnet", `${titreT("Carnet")}<label class="c">Note du ${long(jour)}<textarea id="note" style="min-height:170px" placeholder="Ce qui reste flou, à revoir demain">${esc(B.day_notes[jour] || "")}</textarea></label><div><p style="font-weight:600;margin-bottom:10px">À rattraper</p>${r.length ? `<ul class="obj">${r.map((x) => ligneObj(x, 1)).join("")}</ul>` : '<p class="doux">Rien en retard.</p>'}</div>`);
  if (!t) return;
  const j = jour;
  $("#note").oninput = (e) => {
    B.day_notes[j] = e.target.value;
    clearTimeout(nt);
    nt = setTimeout(essai(() => api("notes/save", { day_iso: j, note: B.day_notes[j] })), 350);
  };
}

const PRESETS = {
  pluie_camp: { feu: 0.35, pluie: 0.55, orage: 0.15, brun: 0.0, gamma: 0.0, musique: 0.35 },
  orage: { feu: 0.20, pluie: 0.65, orage: 0.55, brun: 0.25, gamma: 0.0, musique: 0.25 },
  deep40: { feu: 0.0, pluie: 0.25, orage: 0.0, brun: 0.45, gamma: 0.45, musique: 0.20 },
  feu: { feu: 0.45, pluie: 0.0, orage: 0.0, brun: 0.0, gamma: 0.0, musique: 0.35 },
  silence: { feu: 0.0, pluie: 0.0, orage: 0.0, brun: 0.0, gamma: 0.0, musique: 0.0 },
};

function ambiance() {
  const channels = [
    ["feu", "Feu de camp"],
    ["pluie", "Pluie douce"],
    ["orage", "Orage lointain"],
    ["brun", "Bruit brun"],
    ["gamma", "Ondes gamma 40 Hz (au casque)"],
  ];
  const t = tiroir("son", `
    ${titreT("Ambiance")}
    <div class="preset-row">
      <button type="button" data-preset="pluie_camp">Pluie au camp</button>
      <button type="button" data-preset="orage">Nuit d’orage</button>
      <button type="button" data-preset="deep40">Concentration, 40 Hz</button>
      <button type="button" data-preset="feu">Feu seul</button>
      <button type="button" data-preset="silence">Silence</button>
    </div>
    <div class="pile" style="gap:11px">
      ${channels.map(([k, lbl]) => `<label class="c" style="font-size:14.5px">${lbl}<input type="range" min="0" max="1" step="0.05" value="${son[k] || 0}" data-amb="${k}"></label>`).join("")}
    </div>
    <label class="c" style="font-size:14.5px">Sons de l’interface<input type="range" min="0" max="1" step="0.05" value="${volumeSons()}" id="vsons"></label>
    <div class="rang"><button class="b pt" data-bip="codec">Radio</button><button class="b pt" data-bip="alerte">Alerte</button><button class="b pt" data-bip="mission">Début de session</button><button class="b pt" data-bip="reussite">Étape réussie</button></div>
    <p class="doux">Tout à gauche, l’interface est muette. La musique se règle dans le lecteur, en bas à droite.</p>`);
  if (!t) return;
  $("#vsons", t).oninput = (e) => volumeSons(+e.target.value);
  $("#vsons", t).onchange = () => bip("choix");
  t.querySelectorAll("[data-bip]").forEach((b) => (b.onclick = () => bip(b.dataset.bip)));
  $$("[data-amb]", t).forEach((el) => {
    el.oninput = (e) => {
      const k = e.target.dataset.amb;
      son[k] = +e.target.value;
      amb.set(k, son[k]);
      garde("son", son);
    };
  });
  $$("[data-preset]", t).forEach((btn) => {
    btn.onclick = () => {
      const p = PRESETS[btn.dataset.preset];
      Object.assign(son, p);
      amb.applyAll(son);
      if (btn.dataset.preset === "silence") { if (mus.joue) mus.bascule(); } else mus.volume(son.musique);
      garde("son", son);
      fermerTiroir();
      ambiance();
    };
  });
}

function ouvrirTuteurTiroir(moduleCode, contextHint = "") {
  bip("codec");
  const t = tiroir("tuteur-ctx", `
    ${titreT("Tuteur, " + moduleCode)}
    ${contextHint ? `<p class="doux" style="font-size:13.5px">Contexte actif lié à ton exercice en cours.</p>` : ""}
    <div class="chat" id="tchat" style="max-height:54vh"><p class="doux">Pose ta question sur ${moduleCode}…</p></div>
    ${IA() ? `<form id="ftchat" class="pile" style="gap:10px"><textarea name="q" style="min-height:70px" placeholder="Explique-moi cette étape…" required></textarea><button class="b p">Envoyer</button></form>` : sansIA("Ajoute ta clé DeepSeek pour le tuteur.")}`);
  if (!t) return;
  $("#ftchat", t)?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget, q = f.q.value.trim();
    if (!q) return;
    const c = $("#tchat", t);
    c.insertAdjacentHTML("beforeend", bulle({ role: "user", content: q }) + '<p class="doux" id="tatt">Réflexion…</p>');
    c.scrollTop = 1e9;
    f.q.value = "";
    $(".b.p", f).disabled = true;
    try {
      const r = await api(`tutor/${moduleCode}/chat`, { message: q, model: modele(), active_doc_hint: contextHint || null });
      $("#tatt", t).outerHTML = bulle({ content: r.reply, sources: r.sources });
      c.scrollTop = 1e9;
    } catch (err) {
      if ($("#tatt", t)) $("#tatt", t).textContent = err.message;
    }
    $(".b.p", f).disabled = false;
  });
}

const lire = essai(async (id, page) => {
  const t = await api(`files/${id}/text`), d = t.doc, L = $("#lecteur"), im = PHOTO.includes(d.ext);
  const isIframe = d.ext === ".pdf" || d.ext === ".html" || d.ext === ".htm";
  L.innerHTML = `<div class="rang entre"><strong style="flex:1">${esc(d.title)}</strong><button class="b pt" data-ouvrir="${id}">Ouvrir dans Windows</button><button class="b pt p" data-a="fermerl">Fermer</button></div>${
    isIframe
      ? `<iframe title="${esc(d.title)}" src="/api/files/${id}${d.ext === ".pdf" ? `#view=FitH${page ? "&page=" + page : ""}` : ""}"></iframe>`
      : im
        ? `<div class="img"><img alt="${esc(d.title)}" src="/api/files/${id}"></div>`
        : `<div class="txt">${esc(t.pages.map((p) => p.content).join("\n\n")) || "Pas d’aperçu pour ce fichier. Ouvre-le dans Windows."}</div>`
  }`;
  L.hidden = false;
});
const fermerL = () => { $("#lecteur").hidden = true; $("#lecteur").innerHTML = ""; bouger(); };

function video(id) {
  const v = fiche.videos.find((x) => x.id === id), L = $("#lecteur");
  L.innerHTML = `<div class="rang entre"><strong style="flex:1">${esc(v.title)}</strong><button class="b pt" data-vue="${id}">${v.watched ? "Vue" : "Marquer comme vue"}</button><button class="b pt p" data-a="fermerl">Fermer</button></div><iframe style="background:#000" title="${esc(v.title)}" allow="autoplay;fullscreen;encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.video_id)}?rel=0"></iframe>`;
  L.hidden = false;
}

/* ---------- Plein écran : la fenêtre seulement, sans changer la session ---------- */
const DANS_APP = !!(window.pywebview || window.chrome?.webview); // la vraie fenêtre, pas un navigateur
const enPlein = () => document.body.classList.contains("plein");
const plein = essai(async (on = !enPlein()) => {
  document.body.classList.toggle("plein", on);
  $("#bplein")?.setAttribute("aria-pressed", on);
  $("#dock-session").classList.toggle("mini", on);
  if (DANS_APP) {
    await api("window/fullscreen?enabled=" + on, undefined, "POST");
    if (!on && sess?.display_mode === "pill") await api("window/mode?mode=pill", undefined, "POST");
  } else if (on !== !!document.fullscreenElement) await (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => {});
});
document.addEventListener("fullscreenchange", () => { if (!DANS_APP && !document.fullscreenElement && enPlein()) plein(false); });

/* ---------- Actions & Global Event Delegation ---------- */
const ACT = {
  carnet,
  son: ambiance,
  plein: () => plein(),
  fermert: fermerTiroir,
  fermerl: fermerL,
  finir,
  matieres: async () => { mod = null; await charger(); dessiner(); $("#vue").scrollTop = 0; },
  preparer: () => { const c = J_().s[creneau]; preparer({ ...c, id: `${jour}/${creneau}` }); },
  "preparer-mod": () => preparer({ m: mod, t: nom(mod), o: [], id: null }),
  pause: async () => peindre(await api("focus/pause", undefined, "POST")),
  tourner: () => { cartes.tourne = true; vCartes(); },
  docsess: async () => { const f = await api("modules/" + sess.module_code); tiroir("docs", `${titreT("Mes cours")}<div class="docs" style="columns:1">${listeDocs(f.documents)}</div>`); },
  tutorsess: () => ouvrirTuteurTiroir(sess.module_code, sess.title),
  viderchat: async () => {
    const d = dialogue(`<form method="dialog" class="pile"><h2>Effacer la conversation ?</h2><p>Tes échanges avec le tuteur en ${mod} seront perdus.</p><div class="rang"><button class="b p" value="oui">Effacer</button><button class="b">Annuler</button></div></form>`);
    d.addEventListener("close", essai(async () => { if (d.returnValue !== "oui") return; await api(`tutor/${mod}/history`, undefined, "DELETE"); fiche.tutor_history = []; oTuteur(); }));
  },
  nouvcarte: () => {
    const d = dialogue(`<form class="pile"><h2>Nouvelle carte</h2><label class="c">Matière<select name="m">${exams().map((m) => `<option ${m.code === (filtre === "ALL" ? cartes?.l[0]?.module_code : filtre) ? "selected" : ""}>${m.code}</option>`).join("")}</select></label><label class="c">Question<textarea name="f" required></textarea></label><label class="c">Réponse<textarea name="b" required></textarea></label><div class="rang"><button class="b p">Ajouter</button><button type="button" class="b" id="ann">Annuler</button></div></form>`);
    $("#ann", d).onclick = () => d.close();
    $("form", d).onsubmit = essai(async (e) => { e.preventDefault(); const f = e.target, r = await api("srs/add", { module_code: f.m.value, front: f.f.value, back: f.b.value }); if (!r.created) throw new Error("Cette carte existe déjà."); d.close(); cartes = null; await charger(); dessiner(); info("Carte ajoutée."); });
  },
  reindex: async () => { info("Lecture des dossiers…", 60000); await api("vault/reindex", undefined, "POST"); await charger(); dessiner(); info("Documents et exercices à jour."); },
  reloadpacks: async () => {
    const r = await api("scenarios/reload", undefined, "POST");
    B.packs_summary = r.packs_summary;
    B.fifa = r.fifa;
    if (vue === "mat" && mod) { fiche = await api("modules/" + mod); }
    dessiner();
    const n = Object.values(r.packs_summary).filter((x) => x.pack_loaded).length;
    info(`${n} matières sur 8 ont leurs exercices.`);
  },
  openscendir: async () => { await api("files/open-scenarios-folder", undefined, "POST"); },
};

document.addEventListener("click", essai(async (e) => {
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  const D = b.dataset;

  if (b.parentElement?.dataset?.choix && D.val) {
    $$("button", b.parentElement).forEach((x) => x.setAttribute("aria-pressed", x === b));
    if (b.parentElement.dataset.choix === "confmod") {
      await api("modules/confidence", { module_code: mod, confidence: +D.val });
      fiche.module.self_confidence = +D.val;
    }
    return;
  }

  if (D.v) {
    if (D.v === "jour") { jour = borne(auj()); creneau = maintenant(J_()); }
    if (D.v === "mat") mod = null;
    if (D.v === "cartes") cartes = null;
    if (["prog", "cartes", "mat"].includes(D.v)) await charger();
    aller(D.v);
  } else if (D.a) {
    await ACT[D.a]();
  } else if (D.fmode) {
    await changerModeSession(D.fmode);
  } else if (D.j) {
    jour = D.j === "auj" ? borne(auj()) : B.schedule[+D.j].d;
    creneau = maintenant(J_());
    dessiner();
  } else if (D.jour) {
    jour = D.jour; creneau = maintenant(J_()); aller("jour");
  } else if (D.c) {
    creneau = +D.c; dessiner(); $(`[data-c="${D.c}"]`)?.focus();
  } else if (D.objO) {
    const g = tousObj().find((x) => x.id === D.objO)?.g;
    if (g?.s) await ouvrirMod(g.m, "scen", g.s); else if (g) { await ouvrirMod(g.m, "scen"); ouvrirObjectif(g); }
  } else if (D.modSc) {
    await ouvrirMod(D.modSc, "scen");
  } else if (D.reprise) {
    const r = JSON.parse(D.reprise);
    await ouvrirMod(r.m, "scen", r.s, r.i);
    if (r.e) ouvrirSeance(r.e, r.k);
  } else if (D.openSc) {
    const [mCode, sId, k] = D.openSc.split("::");
    await ouvrirMod(mCode, "scen", sId, k === undefined ? null : +k);
  } else if (D.mod) {
    await ouvrirMod(D.mod, "docs");
  } else if (D.ong) {
    onglet = D.ong; vModule();
  } else if (D.scen) {
    ouvrirLabo(fiche.pack.scenarios.find((x) => x.id === D.scen), D.exo === undefined ? null : +D.exo);
  } else if (D.doc) {
    await lire(D.doc, D.page);
  } else if (D.ouvrir) {
    await api(`files/${D.ouvrir}/ouvrir`, undefined, "POST");
  } else if (D.video) {
    video(+D.video);
  } else if (D.vue) {
    const v = fiche.videos.find((x) => x.id === +D.vue);
    await api(`videos/${v.id}/watched?watched=${!v.watched}`, undefined, "POST");
    v.watched = !v.watched;
    b.textContent = v.watched ? "Vue" : "Marquer comme vue";
    oVideos();
  } else if (D.ex) {
    ouvrirLabo(fiche.exams.find((x) => x.id === D.ex));
  } else if (D.note) {
    await noterCarte(+D.note);
  }
}));

document.addEventListener("change", essai(async (e) => {
  // Roadmap step checkbox
  const rmId = e.target.dataset.rm;
  if (rmId) {
    const on = e.target.checked;
    fiche.roadmap_progress[rmId] = on;
    e.target.closest(".etape")?.classList.toggle("finie", on);
    await api("roadmap/toggle", { step_id: rmId, module_code: mod, done: on });
    return;
  }
  // Daily objective checkbox
  const id = e.target.dataset.o;
  if (!id) return;
  const on = e.target.checked, av = B.objectives[id];
  B.objectives[id] = { ...av, done: on };
  $$(`[data-o="${id}"]`).forEach((x) => (x.checked = on));
  if (!sess || sess.display_mode === "libre") {
    const f = document.activeElement;
    if (vue === "jour" && $("#tiroir").hidden) { dessiner(); if (f?.dataset?.o) $(`[data-o="${f.dataset.o}"]`)?.focus(); }
  }
  try { await api("objectives/toggle", { obj_id: id, done: on }); }
  catch (x) { B.objectives[id] = av; e.target.checked = !on; dessiner(); throw x; }
  if (!$("#tiroir").hidden && $("#tiroir").dataset.n === "carnet") dessiner();
}));

document.addEventListener("click", (e) => { if (e.target.id !== "dtime") return; const d = $("#dock-session").classList; laboOuvert() ? d.toggle("large") : d.toggle("mini"); });
document.addEventListener("keydown", (e) => {
  if (e.key === "F11") { e.preventDefault(); return plein(); }
  const ec = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
  if (laboOuvert() && e.key !== "Escape") return;
  if (e.key === "Escape") { if (!$("#lecteur").hidden) fermerL(); else if (!$("#tiroir").hidden) fermerTiroir(); }
  if (ec || $("dialog") || e.ctrlKey || e.altKey) return;
  if (e.target.tagName !== "BUTTON" && e.key === " ") {
    if (sess && sess.display_mode === "sanctuaire") { e.preventDefault(); essai(ACT.pause)(); }
    else if (vue === "cartes" && cartes?.l.length && !cartes.tourne) { e.preventDefault(); ACT.tourner(); }
  }
  if (vue === "cartes" && cartes?.tourne && /^[1-4]$/.test(e.key)) noterCarte(+e.key);
  if (vue === "jour" && (!sess || sess.display_mode === "libre") && /^Arrow(Left|Right)$/.test(e.key)) {
    const i = B.schedule.indexOf(J_()) + (e.key === "ArrowLeft" ? -1 : 1);
    if (B.schedule[i]) { jour = B.schedule[i].d; creneau = maintenant(J_()); dessiner(); }
  }
});

for (const t of ["pointermove", "pointerdown", "keydown"]) addEventListener(t, () => sess && bouger());
let dernier = auj();
setInterval(() => {
  if (B && auj() !== dernier) {
    if (jour === borne(dernier)) jour = borne(auj());
    dernier = auj();
    if ((!sess || sess.display_mode === "libre") && vue === "jour") { creneau = maintenant(J_()); dessiner(); }
  }
}, 20000);
addEventListener("beforeunload", () => {
  const n = $("#note");
  if (n) navigator.sendBeacon("/api/notes/save", new Blob([JSON.stringify({ day_iso: jour, note: n.value })], { type: "application/json" }));
});

window.__braiseFinishSession = () => { if (sess && !sess.verif) finir(); };

brancher({
  api, esc, essai, info, garde, exams, nom, ecart, long, cap, hms, IA, modele,
  B: () => B, fiche: () => fiche, mod: () => mod,
  trouverDoc: findDocByName, pageDoc: extractDocPage, tuteur: ouvrirTuteurTiroir,
  recharger: async () => { await charger(); if (mod) fiche = await api("modules/" + mod); },
  rafraichir: () => { const y = $("#vue").scrollTop; dessiner(); $("#vue").scrollTop = y; },
  son: bip,
  pauseMusique: () => { if (mus?.joue) mus.bascule(); },
  majProfil: (m, f) => { if (fiche) fiche.fifa = f; if (B.fifa?.modules) B.fifa.modules[m] = f; },
});

essai(async () => {
  await charger();
  mus = window.__mus = new Musique({ locales: () => B.audio_tracks, info });
  jour = borne(auj());
  creneau = maintenant(J_());
  dessiner();
  if (B.focus_live.active) entrer(B.focus_live);
})();
