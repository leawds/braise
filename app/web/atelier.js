/* Calculateurs de première année : conversions, nombres signés, IEEE 754, fonctions logiques, tris pas à pas. */
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const CH = "0123456789ABCDEF";

/* ---------- calculs (testés par outils/tester_atelier.mjs) ---------- */
export function lireBase(texte, base) {
  const t = texte.trim().toUpperCase().replace(",", ".");
  if (!/^[0-9A-F]+(\.[0-9A-F]+)?$/.test(t)) throw Error("Écris un nombre positif, par exemple 101,11 ou 2AF.");
  const [e, f = ""] = t.split(".");
  if (e.length > 32 || f.length > 24) throw Error("Nombre trop long.");
  let n = 0n, d = 1n;
  const B = BigInt(base);
  for (const c of e + f) {
    const v = CH.indexOf(c);
    if (v >= base) throw Error(`Le chiffre ${c} n’existe pas en base ${base}.`);
    n = n * B + BigInt(v);
  }
  for (let i = 0; i < f.length; i++) d *= B;
  return { n, d, chiffres: t };
}
export function ecrireBase({ n, d }, base, max = 12) {
  const B = BigInt(base);
  let q = n / d, r = n % d, e = "", f = "", pasE = [], pasF = [];
  if (q === 0n) e = "0";
  while (q > 0n) { pasE.push([q, q / B, CH[Number(q % B)]]); e = CH[Number(q % B)] + e; q /= B; }
  while (r > 0n && f.length < max) { const x = r * B; pasF.push([r, x, CH[Number(x / d)]]); f += CH[Number(x / d)]; r = x % d; }
  return { texte: f ? `${e},${f}` : e, coupe: r > 0n, pasE, pasF };
}
export function signes(v, n) {
  const max = 2 ** (n - 1), bin = (x) => x.toString(2).padStart(n, "0"), inv = (s) => [...s].map((c) => (c === "0" ? "1" : "0")).join("");
  const abs = bin(Math.abs(v));
  const hors = Math.abs(v) > max - 1;
  return {
    abs,
    sva: hors ? null : (v < 0 ? "1" : "0") + abs.slice(1),
    c1: hors ? null : v < 0 ? inv(abs) : abs,
    c2: v < -max || v > max - 1 ? null : bin(v < 0 ? 2 ** n + v : v),
  };
}
export function ieee(x) {
  const v = new DataView(new ArrayBuffer(4));
  v.setFloat32(0, x);
  const b = v.getUint32(0).toString(2).padStart(32, "0");
  return { s: b[0], e: b.slice(1, 9), m: b.slice(9), hexa: v.getUint32(0).toString(16).toUpperCase().padStart(8, "0"), exact: v.getFloat32(0) };
}
export function deIeee(hexa) {
  const h = hexa.trim().toUpperCase().replace(/^0X/, "");
  if (!/^[0-9A-F]{8}$/.test(h)) throw Error("Il faut 8 chiffres hexadécimaux, par exemple C1480000.");
  const v = new DataView(new ArrayBuffer(4));
  v.setUint32(0, parseInt(h, 16));
  return v.getFloat32(0);
}
/* expression logique : + (ou), . ou rien (et), ' ou ! (non), ^ (ou exclusif) */
export function logique(texte) {
  const s = texte.replace(/\s+/g, "").replace(/[⊕]/g, "^").replace(/[·*]/g, ".").replace(/¬/g, "!").replace(/’/g, "'").toUpperCase();
  const vars = [...new Set(s.match(/[A-Z]/g) || [])].sort();
  if (!vars.length) throw Error("Écris une expression, par exemple A.B' + C.");
  if (vars.length > 4) throw Error("Quatre variables au maximum.");
  let i = 0;
  const ou = () => { let g = xor(); while (s[i] === "+") { i++; const a = g, b = xor(); g = (v) => a(v) | b(v); } return g; };
  const xor = () => { let g = et(); while (s[i] === "^") { i++; const a = g, b = et(); g = (v) => a(v) ^ b(v); } return g; };
  const et = () => { let g = non(); while (s[i] === "." || (s[i] && /[A-Z(!01]/.test(s[i]))) { if (s[i] === ".") i++; const a = g, b = non(); g = (v) => a(v) & b(v); } return g; };
  const non = () => {
    let g;
    if (s[i] === "!") { i++; const a = non(); return (v) => 1 - a(v); }
    if (s[i] === "(") { i++; g = ou(); if (s[i] !== ")") throw Error("Il manque une parenthèse fermante."); i++; }
    else if (/[01]/.test(s[i] || "")) { const c = +s[i++]; g = () => c; }
    else if (/[A-Z]/.test(s[i] || "")) { const k = vars.indexOf(s[i++]); g = (v) => v[k]; }
    else throw Error(s[i] ? `Je ne comprends pas « ${s[i]} » ici.` : "L’expression s’arrête trop tôt.");
    while (s[i] === "'") { i++; const a = g; g = (v) => 1 - a(v); }
    return g;
  };
  const f = ou();
  if (i < s.length) throw Error(`Je ne comprends pas « ${s[i]} » ici.`);
  const n = vars.length, lignes = [];
  for (let k = 0; k < 1 << n; k++) { const v = vars.map((_, j) => (k >> (n - 1 - j)) & 1); lignes.push({ v, f: f(v) }); }
  return { vars, lignes };
}
export function simplifier(n, un) {
  if (!un.length) return ["0"];
  if (un.length === 1 << n) return ["1"];
  let cours = [...new Set(un.map((k) => k.toString(2).padStart(n, "0")))], premiers = new Set();
  while (cours.length) {
    const pris = new Set(), suite = new Set();
    for (const a of cours) for (const b of cours) {
      const d = [...a].map((c, i) => (c !== b[i] ? i : -1)).filter((i) => i >= 0);
      if (d.length === 1 && a[d[0]] !== "-" && b[d[0]] !== "-") { pris.add(a); pris.add(b); suite.add(a.slice(0, d[0]) + "-" + a.slice(d[0] + 1)); }
    }
    cours.forEach((a) => pris.has(a) || premiers.add(a));
    cours = [...suite];
  }
  const P = [...premiers], couvre = (p, k) => [...k.toString(2).padStart(n, "0")].every((c, i) => p[i] === "-" || p[i] === c);
  let mieux = null;
  for (let m = 1; m < 1 << P.length; m++) {
    const c = P.filter((_, i) => m >> i & 1);
    if (mieux && c.length > mieux.length) continue;
    if (!un.every((k) => c.some((p) => couvre(p, k)))) continue;
    const lit = (l) => l.join("").replace(/-/g, "").length;
    if (!mieux || c.length < mieux.length || lit(c) < lit(mieux)) mieux = c;
  }
  return mieux;
}
export function trier(T, nom) {
  const t = [...T], n = t.length, pas = [];
  const note = (txt, v = [], fixe = []) => pas.push({ t: [...t], txt, v, fixe });
  const suite = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
  if (nom === "selection") for (let i = 0; i < n - 1; i++) {
    let p = i;
    for (let j = i + 1; j < n; j++) if (t[j] < t[p]) p = j;
    const m = t[p];
    [t[i], t[p]] = [t[p], t[i]];
    note(p === i ? `i = ${i} : le plus petit de la partie droite est ${m}, déjà en place.` : `i = ${i} : le plus petit de la partie droite est ${m} (case ${p}), on l’échange avec la case ${i}.`, [i, p], suite(0, i + 1));
  }
  if (nom === "insertion") for (let i = 1; i < n; i++) {
    const x = t[i];
    let j = i;
    while (j > 0 && t[j - 1] > x) { t[j] = t[j - 1]; j--; }
    t[j] = x;
    note(j === i ? `i = ${i} : ${x} est déjà à sa place.` : `i = ${i} : on décale ${i - j} valeur${i - j > 1 ? "s" : ""} et on pose ${x} en case ${j}.`, [j], suite(0, i + 1));
  }
  if (nom === "bulles") for (let fin = n - 1, ech = true; ech && fin > 0; fin--) {
    ech = false;
    for (let j = 0; j < fin; j++) if (t[j] > t[j + 1]) { [t[j], t[j + 1]] = [t[j + 1], t[j]]; ech = true; note(`On échange les cases ${j} et ${j + 1}.`, [j, j + 1], suite(fin + 1, n)); }
    if (!ech) note("Aucun échange pendant ce passage : c’est trié.", [], suite(0, n));
  }
  return { pas, fin: t };
}
export function dicho(T, x) {
  const t = [...T].sort((a, b) => a - b), pas = [];
  let d = 0, f = t.length - 1;
  while (d <= f) {
    const m = d + f >> 1;
    const zone = Array.from({ length: f - d + 1 }, (_, i) => d + i);
    if (t[m] === x) { pas.push({ t, v: [m], fixe: zone, txt: `Milieu ${m} : ${t[m]}. Trouvé en case ${m}.` }); return { pas, pos: m }; }
    pas.push({ t, v: [m], fixe: zone, txt: `Milieu ${m} : ${t[m]} est plus ${t[m] < x ? "petit" : "grand"} que ${x}, on garde la partie ${t[m] < x ? "droite" : "gauche"}.` });
    if (t[m] < x) d = m + 1; else f = m - 1;
  }
  pas.push({ t, v: [], fixe: [], txt: `Il ne reste aucune case : ${x} est absent.` });
  return { pas, pos: -1 };
}

/* ---------- affichage ---------- */
const STYLE = `.atl{display:grid;gap:20px}.atl .cols{display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr);gap:18px;align-items:start}.atl form{display:grid;gap:14px}
.atl table{border-collapse:collapse;font-variant-numeric:tabular-nums}.atl td,.atl th{padding:5px 14px;border-bottom:1px solid var(--trait);text-align:center}.atl th{font-weight:650}.atl .g{text-align:left}.atl tr.un td{color:var(--feu)}
.atl .res{font:300 30px/1.25 Spectral,serif;overflow-wrap:anywhere}.atl .res small{font:450 14px Hanken,sans-serif;color:var(--doux);margin-left:8px}.atl .defil{overflow-x:auto}
.atl .bits{display:flex;flex-wrap:wrap;gap:4px 14px}.atl .bits span{overflow-wrap:anywhere;font-variant-numeric:tabular-nums;letter-spacing:.06em;padding:6px 10px;border-radius:8px;background:var(--champ)}.atl .bits small{display:block;letter-spacing:0;color:var(--doux)}
.atl .cases{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 14px}.atl .cases i{font-style:normal;min-width:44px;padding:8px 6px;text-align:center;border-radius:8px;border:1px solid var(--trait);background:var(--champ);font-variant-numeric:tabular-nums}.atl .cases i.fx{border-color:rgb(143 240 164/.5)}.atl .cases i.vu{background:var(--feu);color:#1f1006;border-color:var(--feu)}
@media(max-width:820px){.atl .cols{grid-template-columns:minmax(0,1fr)}}`;

const table = (tete, lignes, cl = () => "") => `<div class="defil"><table><tr>${tete.map((x) => `<th>${x}</th>`).join("")}</tr>${lignes.map((l, i) => `<tr class="${cl(i)}">${l.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</table></div>`;
const champ = (nom, titre, val, aide = "") => `<label class="c">${titre}<input type="text" name="${nom}" value="${esc(val)}" autocomplete="off" spellcheck="false">${aide ? `<span>${aide}</span>` : ""}</label>`;
const liste = (nom, titre, opts, val) => `<label class="c">${titre}<select name="${nom}">${opts.map(([k, t]) => `<option value="${k}"${String(k) === String(val) ? " selected" : ""}>${t}</option>`).join("")}</select></label>`;
const bloc = (t, h) => `<div class="pan"><h3 style="margin-bottom:12px">${t}</h3>${h}</div>`;

const BASES = [[2, "2 (binaire)"], [8, "8 (octal)"], [10, "10 (décimal)"], [16, "16 (hexadécimal)"], [3, "3"], [4, "4"], [5, "5"], [6, "6"], [7, "7"]];
const OUTILS = {
  bases: ["Changer de base",
    () => champ("x", "Nombre", "45,625", "La virgule est acceptée.") + liste("de", "Écrit en base", BASES, 10) + liste("vers", "À convertir en base", BASES, 2),
    (d) => {
      const de = +d.de, vers = +d.vers, v = lireBase(d.x, de), r = ecrireBase(v, vers), dec = ecrireBase(v, 10, 20);
      const [e, f = ""] = v.chiffres.split(".");
      let h = bloc("Résultat", `<p class="res">${r.texte}${r.coupe ? "…" : ""}<small>en base ${vers}</small></p>${r.coupe ? `<p class="doux" style="margin-top:8px">La partie fractionnaire ne s’arrête pas : on garde 12 chiffres.</p>` : ""}`);
      if (de !== 10) h += bloc(`De la base ${de} vers la base 10`, `<p>${[...e + f].map((c, i) => `${CH.indexOf(c)} × ${de}<sup>${e.length - 1 - i}</sup>`).join(" + ")} = <strong>${dec.texte}${dec.coupe ? "…" : ""}</strong></p>`);
      if (vers !== 10) {
        const un = Number(v.d);
        if (r.pasE.length) h += bloc(`Partie entière : divisions par ${vers}`, table(["Nombre", "Quotient", "Reste"], r.pasE) + `<p class="doux" style="margin-top:10px">On lit les restes de bas en haut.</p>`);
        if (r.pasF.length) h += bloc(`Partie fractionnaire : multiplications par ${vers}`, table(["Fraction", `× ${vers}`, "Chiffre"], r.pasF.map(([a, b, c]) => [+(Number(a) / un).toFixed(10), +(Number(b) / un).toFixed(10), c].map((x) => String(x).replace(".", ",")))) + `<p class="doux" style="margin-top:10px">On lit les chiffres de haut en bas.</p>`);
      }
      return h;
    }],
  signes: ["Nombres négatifs",
    () => champ("x", "Entier en décimal", "-37") + liste("n", "Nombre de bits", [[4, 4], [5, 5], [6, 6], [7, 7], [8, 8], [12, 12], [16, 16]], 8),
    (d) => {
      const v = Number(d.x.trim().replace("−", "-")), n = +d.n;
      if (!Number.isInteger(v) || Math.abs(v) > 1e6) throw Error("Écris un entier, par exemple -37.");
      const r = signes(v, n), non = `<span class="doux">impossible sur ${n} bits</span>`, max = 2 ** (n - 1);
      return bloc("Résultat", table(["Représentation", "Code"], [["Signe et valeur absolue", r.sva ?? non], ["Complément à 1", r.c1 ?? non], ["Complément à 2", r.c2 ?? non]]))
        + (v < 0 && r.c2 ? bloc("Comment faire", `<ol class="pas"><li>Écris ${-v} en binaire sur ${n} bits : ${r.abs}</li>${r.c1 ? `<li>Inverse tous les bits : ${r.c1}. C’est le complément à 1.</li><li>Ajoute 1 : ${r.c2}. C’est le complément à 2.</li>` : `<li>Calcule 2<sup>${n}</sup> − ${-v} : ${r.c2}. C’est le plus petit nombre possible, il n’existe qu’en complément à 2.</li>`}</ol>`) : "")
        + bloc(`Ce qui tient sur ${n} bits`, `<p>En complément à 2 : de ${-max} à ${max - 1}. En signe et valeur absolue et en complément à 1 : de ${1 - max} à ${max - 1}.</p>`);
    }],
  ieee: ["Virgule flottante",
    () => champ("x", "Nombre décimal", "-12,5") + champ("h", "Ou code hexadécimal", "", "Huit chiffres. S’il est rempli, on décode."),
    (d) => {
      const x = d.h.trim() ? deIeee(d.h) : Number(d.x.trim().replace(",", ".").replace("−", "-"));
      if (!Number.isFinite(x) || (!d.h.trim() && !d.x.trim())) throw Error("Écris un nombre, par exemple -12,5.");
      const r = ieee(x), E = parseInt(r.e, 2), abs = Math.abs(r.exact), fr = (y) => String(y).replace(".", ",");
      let h = bloc("Simple précision, 32 bits", `<div class="bits"><span><small>Signe</small>${r.s}</span><span><small>Exposant</small>${r.e}</span><span><small>Mantisse</small>${r.m}</span></div><p class="res" style="margin-top:14px">${r.hexa}<small>en hexadécimal</small></p>`);
      if (E > 0 && E < 255) h += bloc("Comment faire", `<ol class="pas"><li>Signe : ${r.s === "1" ? "négatif, donc 1" : "positif, donc 0"}.</li><li>Valeur absolue en binaire, puis forme normalisée : 1,${r.m.replace(/0+$/, "") || "0"} × 2<sup>${E - 127}</sup>.</li><li>Exposant : ${E - 127} + 127 = ${E}, soit ${r.e}.</li><li>Mantisse : les chiffres après la virgule, complétés par des 0 jusqu’à 23 bits.</li></ol>${abs !== Math.abs(x) ? `<p class="doux" style="margin-top:10px">Ce nombre ne tombe pas juste en binaire. La valeur rangée est ${fr(r.exact)}.</p>` : `<p style="margin-top:10px">Valeur : <strong>${fr(r.exact)}</strong></p>`}`);
      return h;
    }],
  logique: ["Fonctions logiques",
    () => champ("x", "Expression", "A.B' + B.C + A.C", "+ pour OU, un point pour ET, une apostrophe pour NON, ^ pour OU exclusif. Quatre variables au plus."),
    (d) => {
      const { vars, lignes } = logique(d.x), n = vars.length, un = lignes.flatMap((l, i) => (l.f ? [i] : []));
      const barre = (v) => `<span style="text-decoration:overline">${v}</span>`;
      const terme = (p) => /^[01]$/.test(p) && n > 1 ? p : [...p].map((c, i) => (c === "-" ? "" : c === "1" ? vars[i] : barre(vars[i]))).join("") || "1";
      const simp = un.length === 0 ? "0" : un.length === lignes.length ? "1" : simplifier(n, un).map(terme).join(" + ");
      const dis = un.map((k) => lignes[k].v.map((b, i) => (b ? vars[i] : barre(vars[i]))).join("")).join(" + ") || "0";
      const con = lignes.filter((l) => !l.f).map((l) => `(${l.v.map((b, i) => (b ? barre(vars[i]) : vars[i])).join(" + ")})`).join(" · ") || "1";
      return bloc("Forme simplifiée", `<p class="res">F = ${simp}</p>`)
        + bloc("Table de vérité", table(["n°", ...vars, "F"], lignes.map((l, i) => [i, ...l.v, l.f]), (i) => (lignes[i].f ? "un" : "")))
        + bloc("Première forme canonique", `<p>${dis}</p><p class="doux" style="margin-top:8px">La somme des lignes où F vaut 1${un.length ? ` : Σ(${un.join(", ")})` : ""}.</p>`)
        + bloc("Deuxième forme canonique", `<p>${con}</p><p class="doux" style="margin-top:8px">Le produit des lignes où F vaut 0.</p>`);
    }],
  tris: ["Trier pas à pas",
    () => champ("t", "Tableau", "5 2 8 1 9 3", "Des entiers séparés par des espaces, 12 au plus.") + liste("nom", "Méthode", [["selection", "Tri par sélection"], ["insertion", "Tri par insertion"], ["bulles", "Tri à bulles"]], "selection"),
    (d) => { const T = entiers(d.t), r = trier(T, d.nom); return bloc("Les étapes", cases(T, [], []) + r.pas.map((p) => `<p>${p.txt}</p>${cases(p.t, p.v, p.fixe)}`).join("") + `<p class="doux">Case remplie : ce qui vient de bouger. Contour vert : partie déjà triée.</p>`); }],
  dicho: ["Recherche dichotomique",
    () => champ("t", "Tableau", "3 8 12 16 19 56 86 465", "Il est d’abord trié : la méthode l’exige.") + champ("x", "Valeur cherchée", "56"),
    (d) => { const x = Number(d.x); if (!Number.isInteger(x) || !d.x.trim()) throw Error("Écris un entier à chercher."); const r = dicho(entiers(d.t), x); return bloc("Les étapes", r.pas.map((p) => `<p>${p.txt}</p>${cases(p.t, p.v, p.fixe)}`).join("") + `<p class="doux">Contour vert : la zone où on cherche encore. Case remplie : le milieu.</p>`); }],
};
const entiers = (s) => {
  const t = s.trim().split(/[\s,;]+/).map(Number);
  if (!s.trim() || t.some((x) => !Number.isInteger(x))) throw Error("Écris des entiers séparés par des espaces.");
  if (t.length < 2 || t.length > 12) throw Error("Il faut entre 2 et 12 valeurs.");
  return t;
};
const cases = (t, v, fixe) => `<div class="cases">${t.map((x, i) => `<i class="${v.includes(i) ? "vu" : fixe.includes(i) ? "fx" : ""}">${x}</i>`).join("")}</div>`;

export function atelier(boite, mod) {
  const cles = mod.startsWith("ASD") ? ["tris", "dicho", "bases"] : ["bases", "signes", "ieee", "logique"];
  boite.innerHTML = `<style>${STYLE}</style><div class="atl"><div class="choix">${cles.map((k) => `<button type="button" data-k="${k}">${OUTILS[k][0]}</button>`).join("")}</div><div class="cols"><form class="pan"></form><div class="pile" aria-live="polite"></div></div></div>`;
  const form = boite.querySelector("form"), sortie = boite.querySelector(".pile");
  let k = cles[0];
  const calculer = () => {
    try { sortie.innerHTML = OUTILS[k][2](Object.fromEntries(new FormData(form))); }
    catch (e) { sortie.innerHTML = `<div class="pan"><p>${esc(e.message)}</p></div>`; }
  };
  const ouvrir = (x) => {
    k = x;
    boite.querySelectorAll("[data-k]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.k === k));
    form.innerHTML = OUTILS[k][1]();
    calculer();
  };
  boite.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => ouvrir(b.dataset.k)));
  form.oninput = calculer;
  form.onsubmit = (e) => { e.preventDefault(); calculer(); };
  ouvrir(k);
}
