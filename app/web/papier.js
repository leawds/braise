/* Mise en page « papier » : transforme le Markdown des packs en document composé,
   et convertit la copie de l'étudiant dans les deux sens. */
const ech = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nu = (h) => h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

/* ---------- Code ou formule ? ---------- */
const CODE = /==|!=|["'{}#]|;$|\/\/|<\/?[a-z]|:=|\b(def|import|return|SELECT|INSERT|JOIN|WHERE|NULL|lambda|print|route|interpolator|geometry|while|for)\b|\b[a-zA-Z]\w*\.[a-zA-Z_]\w*|\b[a-z]+_[a-z]{2,}|\b[A-Z]{2,}_[A-Z]+|\b[a-z]{2,}\w*\([^)]*\)\s*$|\.(py|xml|json|html|js|ipynb|pdf)\b|\[[^\]]*:[^\]]*\]|\*\*/;
const MATHS = /^cl\(|^(?:inf|sup) [A-Z]|^arc(?:tan|sin|cos)\b|∼|^\([A-Z]_n\)|^[a-z]_\d$|^\[x\]$|[ℛ′¬⊕∧∨∅→↦⋆∖△∀∃∅⊂∉ℝℕℤℚℂ∘⇔≤≥×·√Σ∑∈∩∪≈−λδωθμσπφΔΠ⇒∞²³⁵]/;
const OPER = /[=≈≤≥×·√Σ∑∫∈∩∪→⇒+−^/∣‖%±<>]|\s-\s|^[−-]?\d/;
// Commandes Unix : jamais des formules
const SHELL = /^(?:[$#]\s+)?(?:sudo|ls|cd|pwd|mkdir|rmdir|rm|cp|mv|cat|more|less|touch|echo|chmod|chown|chgrp|umask|find|grep|sort|cut|head|tail|wc|tr|split|paste|comm|cmp|diff|ps|kill|pkill|pgrep|top|nice|renice|jobs|fg|bg|nohup|su|passwd|useradd|adduser|usermod|userdel|groupadd|addgroup|id|who|whoami|man|date|apt|apt-get|dpkg|tar|mount|umount|ln|locate|bash|sh(?! x)|exit|logout|uname|hostname|logname|vi|nano|sleep|ifconfig|route|ping|netstat|crontab|df|du|read|test|git|sed|awk|export|env|printenv|history|gcc)(?=\s|$)|^--?[A-Za-z][\w-]*$|^~|^\.{1,2}(?:\/|$)|^\/(?:[a-z][\w.*?-]*(?:\/|$))?|^[d-]?(?:[r-][w-][x-]){1,3}$|^(?:\d?>>?|\|)$|^[ugoa]*[+=-][rwx]+(?:$|,)|^\^[[a-z]|[\w\]*?][*?]\.|^\*\.?\w*$|^\w+[*]$|\$[\w#@?*!]/;
const SEQ = /^[ACGTUN\-_ .]{4,}$|^[A-Z]{5,}$/;
const clair = (t) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const estFormule = (h) => {
  const t = clair(h);
  if (SEQ.test(t) || SHELL.test(t)) return false;
  if (/^[(]?[\dA-F,.]+[)]?_\(\d+\)$/.test(t)) return true;
  if (/^(?:[A-Z]\w?|[a-z]+\([^)]*\)|.*[∖∪∩])? ?=? ?\{[^"';]*\}$/.test(t)) return true;
  if (MATHS.test(t) && !/["#]|\bdef\b|nb_|\w\.\w+\(/.test(t)) return true;
  return !CODE.test(t) && (OPER.test(t) || /^[A-Za-zα-ωΑ-Ωµ]\w?$/.test(t) || /^[A-Za-zα-ω]+\([^)]*\)$/.test(t) || /^\([\d\s;,]+\)$/.test(t));
};

/* Exposants, indices et fractions écrits avec des parenthèses, même emboîtés : (a)/(b), a/(b), (a)/b, f(x)/g(x), e^(…), U_(n+1) */
const fermante = (t, i) => { for (let n = 0, k = i; k < t.length; k++) { if (t[k] === "(") n++; else if (t[k] === ")" && !--n) return k; } return -1; };
const ATOME = /^(?:\d{1,3}(?:[ \u00a0]\d{3})+|[\wα-ωΑ-Ωµ,.]+)(?:\^\([^()]*\)|\^[−-]?\w+)?[′″]?/, SUR = /^\s?\/\s?/;
/* Un terme de fraction à partir de i : groupe entre parenthèses, nombre ou nom, appel f(x). Rend [texte, fin] */
function terme(t, i) {
  if (t[i] === "(") { const j = fermante(t, i); return j < 0 ? null : [t.slice(i + 1, j), j + 1, true]; }
  const a = t.slice(i).match(ATOME)?.[0].replace(/[,.]$/, ""); if (!a) return null;
  const k = i + a.length, j = t[k] === "(" ? fermante(t, k) : -1;
  return j < 0 ? [a, k, false] : [t.slice(i, j + 1), j + 1, true];
}
function blocs(t) {
  let o = "";
  for (let i = 0; i < t.length; ) {
    const c = t[i], av = o.slice(-1);
    if (c === "<") { const j = t.indexOf(">", i) + 1; o += t.slice(i, j); i = j; continue; }
    if (c === "&") { const e = t.slice(i).match(/^&#?\w+;/)?.[0] || c; o += e; i += e.length; continue; }
    if ((c === "^" || (c === "_" && /[A-Za-zα-ωΑ-Ωµ]/.test(av))) && t[i + 1] === "(") {
      const j = fermante(t, i + 1);
      if (j > 0) { const b = c === "^" ? "sup" : "sub"; o += `<${b}>${blocs(t.slice(i + 2, j))}</${b}>`; i = j + 1; continue; }
    }
    if (!/[\wα-ωΑ-Ωµ√^_,.)′″]/.test(av) && !/<\/(?:su[bp]|i|b)>$/.test(o)) {
      const a = terme(t, i), s = a && t.slice(a[1]).match(SUR)?.[0], b = s && terme(t, a[1] + s.length);
      if (b && (a[2] || b[2])) { o += `<span class="fr"><span>${blocs(a[0])}</span><span>${blocs(b[0])}</span></span>`; i = b[1]; continue; }
    }
    if (c === "(") { const j = fermante(t, i); if (j > 0) { o += `(${blocs(t.slice(i + 1, j))})`; i = j + 1; continue; } }
    o += c; i++;
  }
  return o;
}

function formule(t) {
  t = t.replace(/([\d)A-F])_\((\w+)\)/g, "$1<sub>$2</sub>");
  // ¬A, ¬(A + B) : la barre de négation
  for (let n = 0; n < 20 && /¬/.test(t); n++) t = t.replace(/¬(?:([A-Za-z](?:_?\d|_\([^()]*\)|<sub>\w+<\/sub>)?|\d)|\(((?:[^()¬]|\([^()¬]*\))*)\)|(<b class="neg">(?:(?!<\/b>).)*<\/b>))/g, (_, a, b, c) => `<b class="neg">${a ?? b ?? c}</b>`);
  t = t.replace(/ \* /g, " × ").replace(/\bsqrt\(/g, "√(");
  t = blocs(t);
  t = t.replace(/\^([*+−-](?![\w(])|[−-]?\w+(?:,\d+)?)/g, "<sup>$1</sup>")
       .replace(/([A-Za-zα-ωΑ-Ωµ])_\{?([A-Za-z0-9ε]{1,8})\}?/g, "$1<sub>$2</sub>")
       .replace(/(?<![A-Za-zÀ-ÿ0-9_]|<(?!span>)[^<>]*>)([a-zI])(\d)(?![\d\w,])/g, "$1<sub>$2</sub>");
  // Une lettre seule est une variable
  return t.split(/(<[^>]+>|&\w+;|&#\d+;)/).map((x, i) => (i % 2 ? x : x.replace(/(?<![A-Za-zÀ-ÿ0-9/])([A-Za-z])(?![A-Za-zÀ-ÿ])/g, "<i>$1</i>"))).join("");
}

const COCHE = '<svg class="coche" viewBox="0 0 16 16" aria-label="vérifié"><path d="M2.5 8.8 6.2 12.4 13.6 3.8"/></svg>';
export function ligne(x, tableau) {
  const garde = [];
  const met = (h) => `\u0001${garde.push(h) - 1}\u0002`;
  x = x.replace(/`([^`]+)`/g, (_, c) => met(estFormule(c) ? `<span class="m">${formule(c)}</span>` : `<code${SEQ.test(c) ? ' class="seq"' : ""}>${c}</code>`));
  x = x.replace(/ ([:;?!»])(?!\S*;)/g, "\u00a0$1").replace(/« /g, "«\u00a0");
  // Un résultat chiffré annoncé par « = », « → » ou « : » s'encadre, comme sur une copie
  if (!tableau) x = x.replace(/((?:=|≈|→|:|soit|donc|est|vaut)\s?)\*\*([^*]{1,38})\*\*/g, (s, a, b) => (/\d/.test(b) && !/^\d+[.)]/.test(b) ? `${a}<strong class="res">${b}</strong>` : s));
  x = x.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^\w*])\*(\S[^*]*?)\*(?=\W|$)/g, "$1<em>$2</em>").replace(/✓/g, COCHE);
  // V_CC, I_B ou R_Th écrits dans une phrase, sans formule : l'indice descend quand même
  x = x.replace(/(?<![\w./\\-])([A-Za-zβαρ])_([A-Za-z0-9]{1,8})(?![\w./\\]*\w[./\\]|[\w_])/g, "$1<sub>$2</sub>");
  return x.replace(/\u0001(\d+)\u0002/g, (_, n) => garde[n]);
}

/* ---------- Tableaux ---------- */
const NOMBRE = /^[−+\-]?\d[\d\s\u202f\u00a0]*([.,]\d+)?\s?%?$/;
function tableau(lignes, simple) {
  const r = lignes.filter((y) => !/^[\s|:-]+$/.test(y) || !/-{3}/.test(y)).map((y) => y.trim().replace(/^\||\|$/g, "").split("|").map((c) => ligne(c.trim(), true)));
  if (simple) return `<table>${r.map((l) => `<tr>${l.map((c) => `<td>${c || "<br>"}</td>`).join("")}</tr>`).join("")}</table>`;
  const T = r[0], C = r.slice(1), n = T.length;
  const tous = C.flatMap((l) => l.slice(1).map(nu)), courts = tous.filter((c) => c.length <= 7).length;
  const chiffres = tous.filter((c) => NOMBRE.test(c)).length;
  const mat = n >= 4 && courts >= tous.length * 0.9 && chiffres >= tous.length * 0.55;
  const num = T.map((_, k) => k > 0 && C.length && C.filter((l) => NOMBRE.test(nu(l[k] || ""))).length >= C.length * 0.6);
  const h = `<table class="${mat ? "grille" : "livre"}"><thead><tr>${T.map((c, k) => `<th${num[k] || mat ? ' class="n"' : ""}>${c}</th>`).join("")}</tr></thead><tbody>${C.map((l) => `<tr>${l.map((c, k) => {
    const v = nu(c), ok = k > 0 && NOMBRE.test(v), cls = [num[k] || mat ? "n" : "", mat && /<strong/.test(c) ? "chemin" : ""].filter(Boolean).join(" ");
    return `<td${cls ? ` class="${cls}"` : ""}${ok ? ` data-rep="${ech(v)}"` : ""}>${c}</td>`;
  }).join("")}</tr>`).join("")}</tbody></table>`;
  return `<figure class="tab">${h}${chiffres >= 6 ? '<figcaption><button type="button" data-refaire>Refaire ce tableau</button></figcaption>' : ""}</figure>`;
}

/* ---------- Programmes ---------- */
const MOTS = "def|return|import|from|for|in|if|elif|else|while|and|or|not|None|True|False|try|except|as|with|lambda|class|yield|break|continue|const|let|var|function|new|SELECT|FROM|JOIN|LEFT|ON|WHERE|GROUP|ORDER|BY|CREATE|TABLE|INSERT|INTO|VALUES|PRIMARY|KEY|REFERENCES";
const MOTS_C = "int|float|double|char|void|struct|typedef|if|else|while|do|for|switch|case|default|break|continue|return|sizeof|NULL|const|unsigned|long";
const listing = (c, lg) => {
  const enC = lg === "c";
  const re = new RegExp(`(${enC ? "/\\*[\\s\\S]*?\\*/|//[^\\n]*" : "#[^\\n]*|//[^\\n]*"})|(&quot;(?:(?!&quot;)[^\\n])*&quot;|&#39;(?:(?!&#39;)[^\\n])*&#39;)|\\b(${enC ? MOTS_C : MOTS})\\b`, "g");
  const h = /^(xml|json|html)$/.test(lg) ? c : c.replace(re, (s, a, b, m) => (a ? a.split("\n").map((x) => `<span class="c1">${x}</span>`).join("\n") : b ? `<span class="c2">${b}</span>` : `<span class="c3">${m}</span>`));
  return `<pre class="prog"><code>${h.split("\n").map((l) => `<span class="l">${l || " "}</span>`).join("")}</code></pre>`;
};

/* ---------- Document ---------- */
const PUCE = /^(\s*)(?:[-*•])\s+(.*)/, NUMERO = /^(\s*)(\d+)[.)]\s+(.*)/;
function liste(L, i) {
  const pile = [], o = [];
  const ferme = () => { const p = pile.pop(); o.push(`</li></${p.t}>`); };
  for (; i < L.length; i++) {
    const a = L[i].match(PUCE), b = !a && L[i].match(NUMERO);
    if (!a && !b) break;
    const ret = (a || b)[1].length, t = a ? "ul" : "ol", txt = a ? a[2] : b[3];
    while (pile.length && ret < pile.at(-1).r) ferme();
    const h = pile.at(-1);
    if (!h || ret > h.r + 1) { o.push(t === "ol" ? `<ol start="${b[2]}">` : "<ul>"); pile.push({ t, r: ret }); }
    else if (h.t !== t) { ferme(); o.push(t === "ol" ? `<ol start="${b[2]}">` : "<ul>"); pile.push({ t, r: ret }); }
    else o.push("</li>");
    o.push(`<li>${ligne(txt)}`);
  }
  while (pile.length) ferme();
  return [o.join(""), i];
}

const indicesSvg = (h) => h.replace(/>([^<>]*)<\/text>/g, (_, x) => `>${x.replace(/(?<![A-Za-z0-9])([A-Za-zβ])_([A-Za-z0-9]{1,8})/g, '$1<tspan dy="4" font-size="75%">$2</tspan><tspan dy="-4">\u200b</tspan>')}</text>`);
/* Une seule ligne de texte brut, avec gras et formules */
export const phrase = (t) => ligne(ech(t));

export function rendre(t) {
  const L = ech(t || "").replace(/\r/g, "").split("\n"), o = [];
  let q = false;
  const finQ = () => { if (q) { o.push("</div></section>"); q = false; } };
  for (let i = 0; i < L.length; ) {
    const x = L[i];
    let m;
    if (!x.trim()) { i++; continue; }
    if ((m = x.trim().match(/^```(\w*)/))) {
      const c = [];
      for (i++; i < L.length && !/^```/.test(L[i].trim()); i++) c.push(L[i]);
      i++;
      if (m[1] === "svg") { const lg = x.trim().slice(6).trim(); o.push(`<figure class="dessin">${indicesSvg(clair(c.join("\n")))}${lg ? `<figcaption>${ligne(lg)}</figcaption>` : ""}</figure>`); continue; }
      const sortie = /sortie/i.test(o.at(-1) || "") && !m[1].match(/python|js|javascript/);
      o.push(m[1] && m[1] !== "text" ? listing(c.join("\n"), m[1]) : `<pre class="${sortie ? "sortie" : "schema"}">${c.join("\n")}</pre>`);
      continue;
    }
    if ((m = x.match(/^#{1,5}\s+(.*)/))) { finQ(); o.push(`<h4>${ligne(m[1])}</h4>`); i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(x)) { const r = []; while (i < L.length && /^\s*\|/.test(L[i])) r.push(L[i++]); o.push(tableau(r)); continue; }
    if (PUCE.test(x) || NUMERO.test(x)) { const [h, k] = liste(L, i); o.push(h); i = k; continue; }
    if ((m = x.trim().match(/^\{\{video:([\w-]+)\}\}$/))) { o.push(`<div class="video" data-v-id="${m[1]}"></div>`); i++; continue; }
    if ((m = x.trim().match(/^!\[([^\]]*)\]\(([\w./-]+)\)$/))) { o.push(`<figure class="image"><img loading="lazy" src="cours/img/${m[2]}" alt="${m[1]}">${m[1] ? `<figcaption>${ligne(m[1])}</figcaption>` : ""}</figure>`); i++; continue; }
    if ((m = x.match(/^&gt;\s*\*\*(Définition|À retenir|Piège|Exemple|À l(?:’|&#39;)examen|Méthode|Astuce)[.: ]*\*\*\s*(.*)/))) {
      const c = [m[2]];
      for (i++; i < L.length && /^\s*&gt;/.test(L[i]); i++) c.push(L[i].replace(/^\s*&gt; ?/, ""));
      const n = clair(m[1]).replace("'", "’"), k = { "Définition": "def", "À retenir": "retenir", "Piège": "piege", "Exemple": "exemple", "Méthode": "methode-e", "Astuce": "exemple" }[n] || "examen";
      o.push(`<aside class="enc ${k}"><h5>${n}</h5>${rendre(clair(c.join("\n")))}</aside>`); continue;
    }
    if ((m = x.match(/^\s*&gt;\s*(.*)/))) { o.push(`<p class="note">${ligne(m[1])}</p>`); i++; continue; }
    // Paragraphe : les lignes qui se suivent restent ensemble
    const p = [x]; i++;
    while (i < L.length && L[i].trim() && !/^(\s*\||```|#{1,5}\s|\s*&gt;)/.test(L[i]) && !PUCE.test(L[i]) && !NUMERO.test(L[i]) && !/^\*\*\d/.test(L[i])) p.push(L[i++]);
    let txt = p.join("\n");
    if ((m = txt.match(/^\*\*((?:\d+[a-h]?|[a-h]\)|\([a-h]\))(?:\s?(?:et|à|,|–|-)\s?\d+)*)(?:[.)]|(?<=\))|(?=\*\*))\s?([^*]*)\*\*\s*/))) {
      finQ(); q = true;
      o.push(`<section class="q"><span class="qn">${m[1].replace(/\s?et\s?/, "–").replace(/[()]/g, "")}</span><div>`);
      txt = (m[2].trim() ? `**${m[2].trim()}** ` : "") + txt.slice(m[0].length);
      if (!txt.trim()) continue;
    }
    if (/^\*[^*][\s\S]*[^*]\*$/.test(txt.trim())) { o.push(`<p class="note">${ligne(txt.trim().slice(1, -1))}</p>`); continue; }
    if (/^`[^`]+`[.,]?$/.test(txt.trim()) && estFormule(txt.trim().replace(/`|[.,]$/g, ""))) { o.push(`<p class="eq">${ligne(txt.trim())}</p>`); continue; }
    o.push(`<p>${txt.split("\n").map((l) => ligne(l)).join("<br>")}</p>`);
  }
  finQ();
  return o.join("");
}

/* ---------- Refaire un tableau : les nombres deviennent des cases à remplir ---------- */
const val = (s) => { const v = s.replace(/[\s\u202f\u00a0%]/g, "").replace("−", "-").replace(",", "."); return v === "" || isNaN(v) ? null : +v; };
const juste = (a, b) => { const x = val(a), y = val(b); return x === null ? null : Math.abs(x - y) <= Math.max(0.011, Math.abs(y) * 0.004); };
export function refaire(b) {
  const f = b.closest("figure"), cases = [...f.querySelectorAll("td[data-rep]")];
  if (f.dataset.jeu) {
    cases.forEach((c) => { c.innerHTML = c.orig; c.classList.remove("juste", "faux"); });
    delete f.dataset.jeu; b.textContent = "Refaire ce tableau"; f.querySelector(".score")?.remove();
    return;
  }
  f.dataset.jeu = "1"; b.textContent = "Remettre la solution";
  b.insertAdjacentHTML("beforebegin", '<span class="score" role="status"></span>');
  const maj = () => { const n = cases.filter((c) => c.classList.contains("juste")).length; f.querySelector(".score").textContent = n === cases.length ? "Tout est juste." : `${n} sur ${cases.length} justes`; f.classList.toggle("gagne", n === cases.length); };
  cases.forEach((c, i) => {
    c.orig = c.innerHTML;
    c.innerHTML = `<input inputmode="decimal" autocomplete="off" aria-label="Case ${i + 1}" style="width:${Math.max(3.2, c.dataset.rep.length + 1.4)}ch">`;
    const e = c.firstChild;
    e.onchange = () => { const r = juste(e.value, c.dataset.rep); c.classList.toggle("juste", r === true); c.classList.toggle("faux", r === false); maj(); };
    e.onkeydown = (k) => { if (k.key === "Enter") { k.preventDefault(); (cases[i + 1]?.firstChild || e).focus(); if (!cases[i + 1]) e.blur(); } };
  });
  maj(); cases[0].firstChild.focus();
}

/* ---------- Copie : texte enregistré ↔ zone d'écriture ---------- */
export function versCopie(t) {
  const L = ech(t || "").split("\n"), o = [];
  const inl = (x) => x.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  for (let i = 0; i < L.length; i++) {
    const x = L[i];
    if (/^\s*\|.*\|\s*$/.test(x)) { const r = []; while (i < L.length && /^\s*\|/.test(L[i])) r.push(L[i++]); i--; o.push(`<table>${r.map((y) => `<tr>${y.trim().replace(/^\||\|$/g, "").split("|").map((c) => `<td>${inl(c.trim()) || "<br>"}</td>`).join("")}</tr>`).join("")}</table>`); continue; }
    if (/^- /.test(x)) { const r = []; while (i < L.length && /^- /.test(L[i])) r.push(L[i++]); i--; o.push(`<ul>${r.map((y) => `<li>${inl(y.slice(2)) || "<br>"}</li>`).join("")}</ul>`); continue; }
    if (/^### /.test(x)) { o.push(`<h4>${inl(x.slice(4))}</h4>`); continue; }
    o.push(`<p>${inl(x) || "<br>"}</p>`);
  }
  return o.join("");
}
export function versTexte(el) {
  const inl = (n) => [...n.childNodes].map((c) => {
    if (c.nodeType === 3) return c.data.replace(/\n/g, " ");
    if (c.nodeType !== 1) return "";
    if (c.tagName === "BR") return "\n";
    const s = inl(c);
    return /^(B|STRONG)$/.test(c.tagName) && s.trim() ? `**${s}**` : s;
  }).join("");
  const o = [];
  for (const n of el.childNodes) {
    if (n.nodeType === 3) { if (n.data.trim()) o.push(n.data); continue; }
    if (n.nodeType !== 1) continue;
    if (n.tagName === "TABLE") o.push(...[...n.rows].map((r) => `| ${[...r.cells].map((c) => inl(c).replace(/\n+/g, " ").replace(/\|/g, "∣").trim()).join(" | ")} |`));
    else if (/^(UL|OL)$/.test(n.tagName)) o.push(...[...n.children].map((c) => `- ${inl(c).replace(/\n+/g, " ").trim()}`));
    else if (/^H\d$/.test(n.tagName)) o.push(`### ${inl(n).trim()}`);
    else o.push(inl(n).replace(/\n$/, ""));
  }
  return o.join("\n").replace(/\s+$/, "");
}
/* Les dessins sont rangés à la suite du texte, dans la même sauvegarde */
export const separe = (s) => { const m = String(s || "").match(/\n?\[\[encre:([\s\S]*)\]\]$/); let e = []; if (m) try { e = JSON.parse(m[1]); } catch { /* dessin illisible */ } return { texte: m ? s.slice(0, m.index) : s || "", encre: e }; };
export const assemble = (texte, encre) => (encre.length ? `${texte}\n[[encre:${JSON.stringify(encre)}]]` : texte);
