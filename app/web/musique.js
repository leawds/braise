/* Lecteur de musique : pistes du disque et morceaux YouTube lus en direct (rien n'est téléchargé). */
const $ = (q, r = document) => r.querySelector(q);
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const mm = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");
const lit = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

// id YouTube | titre | artiste | secondes
const T = (l, g) => l.trim().split("\n").map((x) => { const [id, t, a, d] = x.trim().split("|"); return { id, t, a, d: +d, g }; });
const CATALOGUE = [
  ...T(`lB4PRX737-0|Merry-Go-Round of Life, au piano|Animenz, Le Château ambulant|328
    DEXr8kAesCY|One Summer’s Day, au piano|AtinPiano, Le Voyage de Chihiro|343
    fUWtLKjdIhQ|The Sixth Station, au piano|Torby Brand, Le Voyage de Chihiro|261
    CvRC2LUCNtc|A Town with an Ocean View|Robin Appelqvist, Kiki la petite sorcière|277
    MZgBjQFMPvk|Path of the Wind|Joe Hisaishi, Mon voisin Totoro|227
    sSmK6-O-0gk|Journey of a Lifetime|Evan Call, Frieren|207
    2E_qlyy5N-I|Time Flows Ever Onward|Evan Call, Frieren|141
    wYjuwUjlMkU|Life Is Worth Living|Evan Call, Frieren|133
    HKTjT9tR1nc|A Doll’s Beginning|Evan Call, Violet Evergarden|164
    WOIvunehZzM|The Voice in My Heart, au piano|Torby Brand, Violet Evergarden|168
    mhpRipG9Zss|Katawaredoki|RADWIMPS, Your Name|171
    DjMkfARvGE8|Sparkle, au piano|Theishter, Your Name|363
    d4IGg5dqeO8|Grand Escape, au piano|Animenz, Les Enfants du temps|287
    kgX1gL-uY_8|Watashi no Uso, au piano|Theishter, Your Lie in April|251
    HplbUtQWT8g|lit (var), au piano|Torby Brand, A Silent Voice|185
    Kk60F8a7-Jw|Sadness and Sorrow, au piano|Patrik Pietschmann, Naruto|192
    5Ggnzs2hP3s|Call of Silence, au piano|Animenz, L’Attaque des Titans|366
    rnA4kPAgqHY|Nagisa|Key, Clannad|250
    sFzDQ2OjFko|Hanezeve Caradhina|Kevin Penkin, Made in Abyss|199
    UQbcyOxqDFw|Shiki no Uta|MINMI et Nujabes, Samurai Champloo|298`, "Anime"),
  ...T(`qYcoJpqCha4|Aruarian Dance|Nujabes|251
    IXa0kLOKfwQ|Counting Stars|Nujabes|248
    xSB8trUFX1A|i’m closing my eyes|potsu|119
    6jGPypPNEg4|affection|Jinsang|121
    -Fblw99DC1w|controlla|idealism|341
    1P5BSm_oFJg|Snowman|WYS, Lofi Girl|196
    7ZguAEoNpZw|Soulful|L’indécis|221
    hebk7pJ4xhE|Seasons|Aso|266
    RKi9t4C8PuU|Reflection|Kupla|148
    Ifh1bMKPEgI|Green Tea|Purrple Cat|198
    H0bBroojK0o|Insomnia|Purrple Cat|180
    X2jsVsColgI|At Once|Leavv, Chillhop|134
    WCdUziFPipI|The Dream|SwuM|154
    lZq4UDKja24|Getsomerest / sleepwell|quickly, quickly|333
    CFGLoQIhmow|Mix pour étudier, 2 h 54|Lofi Girl|10442`, "Lo-fi"),
  ...T(`v7wtrkp5Mx4|Prologue|Chris Remo, Firewatch|215
    stnQ_L-lC48|Camp Approach|Chris Remo, Firewatch|163
    Hf37-KDQBxw|City of Tears|Christopher Larkin, Hollow Knight|336
    fWquuWkHVP4|Greenpath|Christopher Larkin, Hollow Knight|218
    N8OHSXvneOE|First Steps|Lena Raine, Celeste|219
    SPa8bPqQfmo|Timber Hearth|Andrew Prahlow, Outer Wilds|205
    VPgZFgOvJDE|Secunda|Jeremy Soule, Skyrim|124
    TLfj3pAlrs4|Nascence|Austin Wintory, Journey|107
    t6vWDz5NzOY|Light of Nibel|Gareth Coker, Ori|260
    woz5qvDdMRM|Beneath the Mask|Lyn, Persona 5|278
    tgKMf2r96o0|Village piaf|Zelda, Breath of the Wild|230
    fI9QzlD_sm0|Spring|ConcernedApe, Stardew Valley|263
    vC1GAZ62NPg|Home (Music Box)|Toby Fox, Undertale|128
    qcWLzWOZL_0|Singing until our voices get lost|Berlinist, Gris|214
    VyS07c8m_Yo|Subwoofer Lullaby, au piano|C418, Minecraft|209
    BIx_cPCoWoI|Living Mice, au piano|C418, Minecraft|173
    28dGu1o_APk|Dry Hands, au piano|C418, Minecraft|102`, "Jeux"),
  ...T(`4VR-6AS0-l4|Nuvole Bianche|Ludovico Einaudi, par Rousseau|401
    Tu96yevGMEA|Experience|Ludovico Einaudi, par Rousseau|385
    GJWU2Y_tGRk|Kiss the Rain|Yiruma, au piano|320
    e6Po2lDHD1I|Comptine d’un autre été|Yann Tiersen, par Andrea Vanzo|196
    SZhqsHSqQ88|Interstellar — Main Theme|Hans Zimmer, arr. Patrik Pietschmann|256
    uh4amiYzxqk|Time, au piano|Hans Zimmer, Inception|283
    kzY7MJtRQXg|On the Nature of Daylight|Max Richter, Camerata Nordica|389
    z9tECKZ60zk|Merry Christmas Mr. Lawrence|Ryuichi Sakamoto|353
    0kYc55bXJFI|Near Light|Ólafur Arnalds|209
    mGigravrjo8|Ab Ovo, au piano|Joep Beving|298
    dIwwjy4slI8|Says|Nils Frahm|500
    aI_0KHVG8so|An Ending (Ascent), au piano|Brian Eno|258
    2WfaotSK3mI|Gymnopédie n° 1|Erik Satie, par Rousseau|245
    WNcsUNKlAKw|Clair de lune|Debussy, par Rousseau|314`, "Piano et films"),
];
const P = {
  play: "M8 5.5v13l10.5-6.5z", pause: "M8.5 5.5v13M15.5 5.5v13", av: "M6 6v12l8.5-6zM17.5 6v12", ar: "M18 6v12l-8.5-6zM6.5 6v12",
  alea: "M4 7h3.5l9 10H20M4 17h3.5l3-3.4M13.5 10.2l3-3.2H20M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5", boucle: "M5 11V9.5A2.5 2.5 0 0 1 7.5 7H18M15.5 4.500L18 7l-2.5 2.500M19 13v1.500a2.5 2.5 0 0 1-2.5 2.500H6M8.5 19.500L6 17l2.5-2.5",
  coeur: "M12 19.500S4.5 15 4.5 9.700A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7.5 1.700C19.5 15 12 19.5 12 19.500z", son: "M5 9.500v5h3.500l4.5 4v-13l-4.5 4zM16 9a4 4 0 0 1 0 6M18.5 6.500a7.5 7.5 0 0 1 0 11", haut: "M6 14.500l6-6 6 6", bas: "M6 9.500l6 6 6-6", croix: "M7 7l10 10M17 7L7 17",
};
const ic = (n, t = 20) => `<svg class="ico" width="${t}" height="${t}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;

export class Musique {
  constructor(outils) {
    this.x = outils; // { locales(), info }
    this.e = { id: null, vol: 0.45, alea: false, boucle: false, fav: [], plus: [], liste: "Anime", ...lit("musique") };
    this.audio = $("#audio"); this.joue = false; this.t = 0; this.d = 0; this.mortes = new Set(); this.rates = 0;
    this.boite = $("#musique");
    this.squelette();
    this.audio.onended = () => this.fin();
    this.audio.onplay = this.audio.onpause = () => { if (this.cur?.f) { this.joue = !this.audio.paused; if (this.joue) this.rates = 0; this.etat(); } };
    this.audio.onerror = () => { if (this.cur?.f && this.audio.src) this.saute("Cette piste ne se lit pas."); };
    setInterval(() => this.horloge(), 250);
    this.poser(this.trouver(this.e.id) || this.liste("Anime")[0]);
  }
  locales() {
    return this.x.locales().map((p) => { const [a, b = ""] = p.title.split(" — "); const c = a === "C418"; return { id: "f:" + p.id, f: p.file_name, t: (c ? b : a).replace(/ \(.*\)$/, ""), a: c ? "C418, Minecraft" : b, d: p.duration, g: "Sur le PC" }; });
  }
  tout() { return [...CATALOGUE, ...this.e.plus, ...this.locales()]; }
  trouver(id) { return this.tout().find((p) => p.id === id); }
  liste(g = this.e.liste) { return g === "Favoris" ? this.e.fav.map((i) => this.trouver(i)).filter(Boolean) : this.tout().filter((p) => p.g === g); }
  garde() { localStorage.setItem("musique", JSON.stringify(this.e)); }
  img(p, grand) { return p.f ? "icone.png" : `https://i.ytimg.com/vi/${p.id}/${grand ? "mqdefault" : "default"}.jpg`; }

  squelette() {
    this.boite.innerHTML = `
      <div class="mu-panneau" inert>
        <nav class="mu-onglets" aria-label="Listes de musique">${["Anime", "Lo-fi", "Jeux", "Piano et films", "Sur le PC", "Favoris"].map((g) => `<button data-mu="liste" data-g="${g}">${g}</button>`).join("")}</nav>
        <ol class="mu-liste"></ol>
        <form class="mu-ajout"><input name="u" type="text" placeholder="Coller un lien YouTube" aria-label="Lien YouTube à ajouter"><button class="b pt">Ajouter</button></form>
      </div>
      <div class="mu-lecteur">
        <div class="mu-art"><img alt=""><div class="mu-yt"><div id="mu-yt"></div></div></div>
        <button class="mu-txt" data-mu="ouvrir" aria-label="Ouvrir ou fermer la liste de musique"><strong></strong><span></span></button>
        <button class="mu-b mu-fav" data-mu="fav" aria-label="Ajouter aux favoris" title="Favori">${ic("coeur", 18)}</button>
        <div class="mu-cmd">
          <button class="mu-b mu-sec" data-mu="alea" title="Lecture aléatoire" aria-label="Lecture aléatoire">${ic("alea", 18)}</button>
          <button class="mu-b" data-mu="ar" title="Précédent" aria-label="Morceau précédent">${ic("ar")}</button>
          <button class="mu-b mu-play" data-mu="play" aria-label="Lecture"></button>
          <button class="mu-b" data-mu="av" title="Suivant" aria-label="Morceau suivant">${ic("av")}</button>
          <button class="mu-b mu-sec" data-mu="boucle" title="Répéter ce morceau" aria-label="Répéter ce morceau">${ic("boucle", 18)}</button>
        </div>
        <div class="mu-temps"><span class="num mu-t">0:00</span><input class="mu-barre" type="range" min="0" max="1000" value="0" aria-label="Avancer dans le morceau"><span class="num mu-d">0:00</span></div>
        <label class="mu-vol">${ic("son", 18)}<input type="range" min="0" max="1" step="0.01" value="${this.e.vol}" aria-label="Volume de la musique"></label>
        <button class="mu-b mu-plie" data-mu="ouvrir" aria-label="Ouvrir ou fermer la liste de musique"></button>
      </div>`;
    const B = this.boite;
    B.addEventListener("pointerenter", () => { if (navigator.onLine) this.pretYT().catch(() => {}); }, { once: true });
    B.addEventListener("click", (e) => { const b = e.target.closest("[data-mu]"); if (b) { e.stopPropagation(); this.action(b); } });
    const s = $(".mu-barre", B);
    s.oninput = () => { this.glisse = true; this.trait(s.value / 1000); $(".mu-t", B).textContent = mm((s.value / 1000) * this.d); };
    s.onchange = () => { this.glisse = false; this.aller((s.value / 1000) * this.d); };
    $(".mu-vol input", B).oninput = (e) => this.volume(+e.target.value);
    $(".mu-ajout", B).onsubmit = (e) => { e.preventDefault(); this.ajouter(e.target); };
  }
  action(b) {
    const k = b.dataset.mu;
    if (k === "play") this.bascule();
    if (k === "av") this.suivant(1);
    if (k === "ar") this.t > 4 ? this.aller(0) : this.suivant(-1);
    if (k === "alea" || k === "boucle") { this.e[k] = !this.e[k]; this.garde(); this.etat(); }
    if (k === "fav") { const i = b.dataset.id || this.cur.id, F = this.e.fav; if (F.includes(i)) { F.splice(F.indexOf(i), 1); const pi = this.e.plus.findIndex((p) => p.id === i); if (pi >= 0) this.e.plus.splice(pi, 1); } else F.push(i); this.garde(); this.peindre(); this.etat(); }
    if (k === "liste") { this.e.liste = b.dataset.g; this.garde(); this.peindre(); $(".mu-liste", this.boite).scrollTop = 0; }
    if (k === "ouvrir") this.ouvrir();
    if (k === "jouer") { const p = this.trouver(b.dataset.id); p.id === this.cur?.id ? this.bascule() : this.lire(p); }
  }
  ouvrir(o = !this.boite.classList.contains("ouvert")) { this.boite.classList.toggle("ouvert", o); $(".mu-panneau", this.boite).inert = !o; if (o) { this.peindre(); $(".mu-liste [aria-current]", this.boite)?.scrollIntoView({ block: "center", behavior: "instant" }); } this.etat(); }

  poser(p, sens = 0) {
    this.cur = p; this.t = 0; this.d = p.d; this.e.id = p.id; this.garde();
    const B = this.boite, im = $(".mu-art img", B), tx = $(".mu-txt", B);
    im.src = this.img(p, true); $("strong", tx).textContent = p.t; $("span", tx).textContent = p.a;
    B.classList.toggle("yt", !p.f);
    if (sens && !matchMedia("(prefers-reduced-motion:reduce)").matches) for (const el of [im, $("strong", tx), $("span", tx)]) el.animate([{ transform: `translateX(${sens * 26}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" });
    this.suivre(); this.etat(); this.trait(0);
  }
  async lire(p, sens = 1, auto = false) {
    if (!auto) this.rates = 0;
    const n = (this.n = (this.n || 0) + 1);
    if (this.joue) await this.fondu(0, 260);
    if (n !== this.n) return;
    this.audio.pause(); if (this.yt?.pauseVideo) this.yt.pauseVideo();
    if (p !== this.cur) this.poser(p, sens);
    this.joue = true; this.etat();
    if (p.f) { this.audio.src = "/api/audio/stream/" + encodeURIComponent(p.f); this.audio.volume = 0; this.audio.play().then(() => this.fondu(1, 500)).catch(() => { if (n === this.n) { this.joue = false; this.etat(); } }); }
    else try { await this.pretYT(); if (n !== this.n) return; this.charge = p.id; this.yt.loadVideoById(p.id); this.yt.setVolume(0); this.fondu(1, 700); }
    catch { this.joue = false; this.etat(); this.x.info("Pas d’internet : écoute la liste « Sur le PC »."); }
    if ("mediaSession" in navigator) { navigator.mediaSession.metadata = new MediaMetadata({ title: p.t, artist: p.a }); navigator.mediaSession.setActionHandler("nexttrack", () => this.suivant(1)); navigator.mediaSession.setActionHandler("previoustrack", () => this.suivant(-1)); }
  }
  bascule() {
    const p = this.cur;
    if (this.joue) { this.joue = false; this.etat(); return this.fondu(0, 220).then(() => { if (this.joue) return; p.f ? this.audio.pause() : this.yt?.pauseVideo?.(); }); }
    if (p.f ? this.audio.src : this.charge === p.id) { this.joue = true; this.etat(); p.f ? this.audio.play() : this.yt.playVideo(); return this.fondu(1, 350); }
    this.lire(p, 0);
  }
  suivant(s, auto = false) {
    const L = this.liste(this.cur.g === "Favoris" ? "Favoris" : this.enListe()).filter((p) => !this.mortes.has(p.id));
    if (!L.length) return;
    let i = L.findIndex((p) => p.id === this.cur.id);
    if (this.e.alea && L.length > 2) { let k; do k = Math.floor(Math.random() * L.length); while (k === i); i = k; } else i = (i + s + L.length) % L.length;
    this.lire(L[i], s, auto);
  }
  enListe() { return this.liste(this.e.liste).some((p) => p.id === this.cur.id) ? this.e.liste : this.cur.g; }
  fin() { this.joue = false; this.e.boucle ? (this.aller(0), this.cur.f ? this.audio.play() : this.yt.playVideo(), (this.joue = true)) : this.suivant(1); }
  saute(m) { this.mortes.add(this.cur.id); this.rates++; if (this.rates < 6) this.suivant(1, true); else { this.joue = false; this.etat(); this.x.info(m); } }
  aller(t) { this.t = t; if (this.cur.f) { if (this.audio.src) this.audio.currentTime = t; } else this.yt?.seekTo?.(t, true); this.horloge(); }
  volume(v) { this.e.vol = v; this.garde(); this.gain(1); const s = $(".mu-vol input", this.boite); if (+s.value !== v) s.value = v; }
  gain(k) { this.k = k; this.audio.volume = this.e.vol * k; this.yt?.setVolume?.(Math.round(this.e.vol * 100 * k)); }
  fondu(vers, ms) {
    cancelAnimationFrame(this.raf); clearInterval(this.pas); const de = this.k ?? 0, t0 = performance.now();
    return new Promise((ok) => { this.pas = setInterval(() => { const p = Math.min(1, (performance.now() - t0) / ms); this.gain(de + (vers - de) * p); if (p === 1) { clearInterval(this.pas); ok(); } }, 30); setTimeout(ok, ms + 80); });
  }
  pretYT() {
    return (this.api ||= new Promise((ok, non) => {
      const fin = setTimeout(() => { this.api = null; non(); }, 12000);
      window.onYouTubeIframeAPIReady = () => {
        this.yt = new YT.Player("mu-yt", { width: "100%", height: "100%", host: "https://www.youtube-nocookie.com", playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, iv_load_policy: 3, origin: location.origin },
          events: { onReady: () => { clearTimeout(fin); ok(); }, onError: (e) => { console.warn("YT embed error", e.data, this.cur?.id); this.saute("Ce morceau n’est pas lisible ici."); }, onStateChange: (e) => { if (this.cur.f) return; if (e.data === 0) this.fin(); if (e.data === 1) { this.rates = 0; if (!this.joue) { this.joue = true; this.etat(); } } this.boite.classList.toggle("vit", e.data === 1); } } });
      };
      const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; s.onerror = () => { clearTimeout(fin); this.api = null; s.remove(); non(); }; document.head.append(s);
    }));
  }
  horloge() {
    if (this.cur.f) { this.t = this.audio.currentTime || 0; if (this.audio.duration) this.d = this.audio.duration; }
    else if (this.yt?.getCurrentTime && this.charge === this.cur.id) { this.t = this.yt.getCurrentTime() || 0; this.d = this.yt.getDuration() || this.cur.d; }
    if (this.glisse) return;
    const B = this.boite, r = this.d ? this.t / this.d : 0;
    $(".mu-t", B).textContent = mm(this.t); $(".mu-d", B).textContent = mm(this.d); $(".mu-barre", B).value = r * 1000; this.trait(r);
  }
  trait(r) { this.boite.style.setProperty("--r", Math.min(1, r)); }
  etat() {
    const B = this.boite, pl = $(".mu-play", B);
    pl.innerHTML = ic(this.joue ? "pause" : "play", 22); pl.setAttribute("aria-label", this.joue ? "Pause" : "Lecture");
    B.classList.toggle("joue", this.joue);
    for (const k of ["alea", "boucle"]) $(`[data-mu="${k}"]`, B).setAttribute("aria-pressed", this.e[k]);
    $(".mu-fav", B).setAttribute("aria-pressed", this.e.fav.includes(this.cur?.id));
    $(".mu-plie", B).innerHTML = ic(B.classList.contains("ouvert") ? "bas" : "haut");
  }
  peindre() {
    const B = this.boite; if (!B.classList.contains("ouvert")) return;
    B.querySelectorAll(".mu-onglets button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.g === this.e.liste));
    const L = this.liste();
    $(".mu-liste", B).innerHTML = L.length ? L.map((p) => `<li ${p.id === this.cur?.id ? 'aria-current="true"' : ""} class="${this.mortes.has(p.id) ? "morte" : ""}"><button data-mu="jouer" data-id="${esc(p.id)}"><img loading="lazy" alt="" src="${this.img(p)}"><span><strong>${esc(p.t)}</strong><span>${esc(p.a)}</span></span><span class="num">${p.d ? mm(p.d) : ""}</span></button><button class="mu-b" data-mu="fav" data-id="${esc(p.id)}" aria-pressed="${this.e.fav.includes(p.id)}" aria-label="Favori">${ic("coeur", 17)}</button></li>`).join("") : `<li class="mu-vide">Appuie sur le cœur d’un morceau pour le retrouver ici.</li>`;
  }
  suivre() {
    const L = $(".mu-liste", this.boite);
    L.querySelectorAll("[aria-current]").forEach((l) => l.removeAttribute("aria-current"));
    const li = L.querySelector(`[data-mu="jouer"][data-id="${CSS.escape(this.cur.id)}"]`)?.parentElement;
    if (!li) return;
    li.setAttribute("aria-current", "true");
    L.scrollTo({ top: li.offsetTop - L.offsetTop - L.clientHeight / 2 + li.clientHeight / 2 });
  }
  async ajouter(f) {
    const id = f.u.value.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/)?.[1];
    if (!id) return this.x.info("Colle un lien YouTube complet.");
    if (this.trouver(id)) return this.x.info("Ce morceau est déjà dans tes listes.");
    let t = "Morceau ajouté", a = "YouTube";
    try { const r = await (await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}`)).json(); t = r.title; a = r.author_name; } catch { /* titre inconnu */ }
    this.e.plus.push({ id, t, a, d: 0, g: "Favoris" }); this.e.fav.push(id); this.e.liste = "Favoris"; this.garde(); f.reset(); this.peindre(); this.x.info("Ajouté à tes favoris.");
  }
}
