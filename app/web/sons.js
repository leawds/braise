/* Sons de l'interface : tout est synthétisé ici, aucun fichier. Esprit infiltration : radio, métal, alerte. */
const lit = () => { try { return { vol: 0.5, ...JSON.parse(localStorage.getItem("sons")) }; } catch { return { vol: 0.5 }; } };
let P = lit(), C, sortie, salle, souffle, dernier = {}, K = 1;

function moteur() {
  if (C) { if (C.state === "suspended") C.resume(); return C; }
  C = new AudioContext({ latencyHint: "interactive" });
  const lim = C.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; lim.connect(C.destination);
  sortie = C.createGain(); sortie.gain.value = P.vol; sortie.connect(lim);
  // Une pièce en métal : écho court, dense, un peu brillant
  const n = C.sampleRate * 1.5, imp = C.createBuffer(2, n, C.sampleRate);
  for (let c = 0; c < 2; c++) { const d = imp.getChannelData(c); for (let i = 0; i < n; i++) { const t = i / C.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 5.2) * (0.6 + 0.4 * Math.sin(2 * Math.PI * (310 + c * 23) * t)); } }
  salle = C.createConvolver(); salle.buffer = imp; const g = C.createGain(); g.gain.value = 0.5; salle.connect(g).connect(sortie);
  souffle = C.createBuffer(1, C.sampleRate * 2, C.sampleRate); const s = souffle.getChannelData(0); for (let i = 0; i < s.length; i++) s[i] = Math.random() * 2 - 1;
  return C;
}
/* Une note : fréquence (ou glissé), forme, enveloppe, filtre, part d'écho */
function note({ f, a, t = 0, d = 0.1, v = 0.2, type = "sine", att = 0.002, filtre, q = 1, echo = 0.2, desac = 0 }) {
  const T = C.currentTime + t, o = C.createOscillator(), g = C.createGain(); o.type = type; o.detune.value = desac;
  o.frequency.setValueAtTime(f, T); if (a) o.frequency.exponentialRampToValueAtTime(a, T + d);
  g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(v * K, T + att); g.gain.exponentialRampToValueAtTime(0.0001, T + d);
  let x = o; if (filtre) { const b = C.createBiquadFilter(); b.type = "lowpass"; b.Q.value = q; b.frequency.setValueAtTime(filtre[0], T); b.frequency.exponentialRampToValueAtTime(filtre[1], T + d); o.connect(b); x = b; }
  x.connect(g); part(g, echo); o.start(T); o.stop(T + d + 0.03);
}
function bruit({ t = 0, d = 0.05, v = 0.1, f = 3000, a, q = 1, type = "bandpass", att = 0.002, echo = 0.15 }) {
  const T = C.currentTime + t, s = C.createBufferSource(), b = C.createBiquadFilter(), g = C.createGain(); s.buffer = souffle; b.type = type; b.Q.value = q;
  b.frequency.setValueAtTime(f, T); if (a) b.frequency.exponentialRampToValueAtTime(a, T + d);
  g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(v * K, T + att); g.gain.exponentialRampToValueAtTime(0.0001, T + d);
  s.connect(b).connect(g); part(g, echo); s.start(T, Math.random()); s.stop(T + d + 0.03);
}
function part(g, e) { g.connect(sortie); if (e) { const s = C.createGain(); s.gain.value = e; g.connect(s).connect(salle); } }

const S = {
  // Curseur de menu : un cran sec, à peine là
  survol() { note({ f: 2350, d: 0.028, v: 0.035, type: "triangle", echo: 0.05 }); },
  // Sélection : clic métallique à deux couches
  choix() { bruit({ d: 0.018, v: 0.16, f: 5200, q: 2 }); note({ f: 1480, a: 1240, d: 0.07, v: 0.11, type: "triangle", echo: 0.25 }); note({ f: 3120, d: 0.035, v: 0.03, echo: 0.3 }); },
  // Validation : double impulsion qui monte, avec un poids en dessous
  valider() { bruit({ d: 0.03, v: 0.16, f: 2600, q: 1.4 }); note({ f: 740, d: 0.09, v: 0.12, type: "triangle", echo: 0.35 }); note({ f: 1109, t: 0.065, d: 0.24, v: 0.13, type: "triangle", echo: 0.55 }); note({ f: 92, a: 54, d: 0.2, v: 0.3, echo: 0.1 }); },
  retour() { note({ f: 930, d: 0.06, v: 0.09, type: "triangle", echo: 0.25 }); note({ f: 620, t: 0.05, d: 0.14, v: 0.1, type: "triangle", echo: 0.35 }); },
  // Feuille qu'on glisse
  page() { bruit({ d: 0.16, v: 0.11, f: 900, a: 4200, q: 0.8, att: 0.04, echo: 0.06 }); bruit({ t: 0.12, d: 0.05, v: 0.08, f: 1500, q: 1, echo: 0.06 }); },
  // Radio : souffle, trille d'appel, déclic de liaison
  codec() { bruit({ d: 0.11, v: 0.1, f: 2100, q: 0.7, echo: 0 }); for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) note({ f: i % 2 ? 1865 : 1397, t: 0.07 + k * 0.33 + i * 0.034, d: 0.036, v: 0.075, type: "square", filtre: [4200, 3600], echo: 0.16 }); bruit({ t: 0.72, d: 0.035, v: 0.16, f: 1700, q: 3, echo: 0.1 }); },
  raccroche() { bruit({ d: 0.03, v: 0.14, f: 1700, q: 3 }); note({ f: 1397, t: 0.02, d: 0.05, v: 0.06, type: "square", filtre: [3400, 1200], echo: 0.15 }); note({ f: 698, t: 0.075, d: 0.09, v: 0.06, type: "square", filtre: [2600, 700], echo: 0.2 }); },
  // Repéré : coup de cordes serrées et éclat métallique
  alerte() { bruit({ d: 0.05, v: 0.3, f: 3400, q: 0.6, echo: 0.5 }); for (const [f, x] of [[587, -9], [622, 8], [880, -5], [932, 11], [1245, 4]]) note({ f: f * 0.93, a: f, d: 0.75, v: 0.075, type: "sawtooth", att: 0.012, filtre: [7200, 900], q: 2, desac: x, echo: 0.8 }); note({ f: 2960, d: 0.5, v: 0.05, echo: 0.9 }); note({ f: 73, a: 41, d: 0.55, v: 0.4, echo: 0.2 }); },
  // Fin d'alerte : la tension retombe
  calme() { for (const [f, t] of [[440, 0], [349, 0.13], [262, 0.26]]) note({ f, t, d: 0.5, v: 0.07, type: "triangle", att: 0.03, echo: 0.7 }); },
  juste() { for (const [f, t] of [[784, 0], [988, 0.07], [1319, 0.14]]) note({ f, t, d: 0.34, v: 0.09, type: "triangle", echo: 0.5 }); note({ f: 2637, t: 0.14, d: 0.3, v: 0.025, echo: 0.8 }); },
  faux() { for (const t of [0, 0.11]) { note({ f: 155, t, d: 0.095, v: 0.17, type: "square", filtre: [900, 400], echo: 0.15 }); note({ f: 164, t, d: 0.095, v: 0.12, type: "square", filtre: [900, 400], echo: 0.15 }); } },
  // Début de mission : montée, impact, nappe grave
  mission() { bruit({ d: 0.62, v: 0.13, f: 260, a: 5200, q: 1.6, att: 0.5, echo: 0.5 }); note({ f: 110, a: 34, t: 0.6, d: 1.3, v: 0.62, echo: 0.3 }); bruit({ t: 0.6, d: 0.35, v: 0.24, f: 700, a: 120, type: "lowpass", echo: 0.9 }); for (const [f, x] of [[146.8, -7], [147.1, 7], [220, 3], [293.7, -4]]) note({ f, t: 0.62, d: 2.2, v: 0.055, type: "sawtooth", att: 0.12, filtre: [1900, 260], q: 3, desac: x, echo: 0.9 }); },
  // Étape réussie : accord large qui s'ouvre
  reussite() { note({ f: 98, a: 49, d: 0.8, v: 0.45, echo: 0.3 }); [[294, 0], [440, 0.1], [587, 0.2], [740, 0.3], [880, 0.42]].forEach(([f, t], i) => { note({ f, t, d: 1.7 - t, v: 0.065, type: "sawtooth", att: 0.03, filtre: [3200, 500], desac: i % 2 ? 6 : -6, echo: 0.8 }); note({ f: f * 2, t, d: 0.6, v: 0.03, type: "triangle", echo: 0.8 }); }); },
};
/* Niveaux réglés à la mesure : un menu reste sous la musique, une alerte passe devant */
const FORCE = { survol: 5, choix: 5.5, page: 6, valider: 4, retour: 4.5, codec: 3.6, raccroche: 4, juste: 3.6, faux: 1.4, calme: 3.4, alerte: 4.2, reussite: 3.2, mission: 1.3 };
const ATTENTE = { survol: 45, choix: 40, page: 90, codec: 900, alerte: 4000 };
export function son(n) {
  if (!P.vol || !S[n]) return;
  const m = performance.now(); if (m - (dernier[n] || -1e9) < (ATTENTE[n] || 60)) return; dernier[n] = m;
  try { moteur(); K = FORCE[n] || 1; S[n](); } catch (e) { console.warn("son", e); }
}
export const volumeSons = (v) => { if (v === undefined) return P.vol; P.vol = v; localStorage.setItem("sons", JSON.stringify(P)); if (sortie) sortie.gain.value = v; return v; };

/* Quel geste fait quel bruit ; ce qui a son propre son (note, réponse, codec, session) est lancé par l'action elle-même */
const MUET = "[data-l=q-choix],[data-l=q-note],[data-l=note],[data-a=tutorsess],[data-l=tuteur],#go,.cp-outils button,[data-refaire],[data-mu],[data-bip]";
const GESTES = [
  ["[data-l=quitter],[data-a=fermert],[data-a=fermerl],[data-a=matieres],dialog .b:not(.p)", "retour"],
  [".reprendre,.b.p,.bp:not(.clair),.pc-l,.lb-nav.pret,[data-l=lu],[data-l=seance],[data-mod-sc],.sujet-l", "valider"],
  ["[data-l=feuille],[data-l=item],[data-l=exo],[data-l=bilan],[data-doc]", "page"],
];
document.addEventListener("click", (e) => {
  const b = e.target.closest("button,summary,input[type=checkbox],input[type=radio],[role=tab]");
  if (!b || b.disabled || b.closest(MUET)) return;
  son((GESTES.find(([s]) => b.matches(s)) || [0, "choix"])[1]);
}, true);
let sous = null;
document.addEventListener("pointerover", (e) => {
  if (!C || e.pointerType === "touch") return; // pas de son avant le premier clic
  const b = e.target.closest("#haut button,.pc-l,.ce-liste button,.lb-rail button,.ong button,.q-choix button,.pc-tete,.sujet-l");
  if (b && b !== sous && !b.disabled) son("survol"); sous = b;
}, { passive: true });
