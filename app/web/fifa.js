// FIFA-style Hexagon Radar Charts, Player Card & Module Performance Cards (pure crisp SVG).
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function statColor(val) {
  if (val >= 82) return "#8ff0a4";
  if (val >= 68) return "#ffd17a";
  if (val >= 50) return "#ffa45c";
  return "#e97b6c";
}

/**
 * Renders a 6-axis FIFA Hexagon Radar SVG.
 * axes: [{ short, label, value (0..99) }, ...] (exact 6 items)
 */
export function renderHexRadar(axes, { size = 250, accent = "#ffa45c", compact = false } = {}) {
  const list = (axes || []).slice(0, 6);
  if (list.length < 3) return "";
  const n = list.length;
  const cx = size / 2;
  const cy = size / 2;
  const r = compact ? size * 0.33 : size * 0.35;
  const pad = compact ? 18 : 26;

  const pt = (idx, frac) => {
    const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
    return [cx + Math.cos(ang) * r * frac, cy + Math.sin(ang) * r * frac];
  };

  const rings = [0.25, 0.5, 0.75, 1.0].map((fr, ri) => {
    const pts = list.map((_, i) => pt(i, fr).map((v) => v.toFixed(1)).join(",")).join(" ");
    return `<polygon points="${pts}" fill="${ri === 3 ? "rgba(248,240,227,0.04)" : "none"}" stroke="rgba(248,240,227,${ri === 3 ? 0.26 : 0.12})" stroke-width="${ri === 3 ? 1.2 : 0.9}" />`;
  }).join("");

  const spokes = list.map((_, i) => {
    const [x2, y2] = pt(i, 1.0);
    return `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(248,240,227,0.14)" stroke-width="0.9" />`;
  }).join("");

  // Floor visual minimum at 8% so a 0-score radar still shows a subtle ember core
  const dataPts = list.map((ax, i) => pt(i, Math.max(0.08, Math.min(1, (ax.value || 0) / 99))));
  const polyStr = dataPts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ");

  const dots = dataPts.map(([x, y], i) => {
    const col = statColor(list[i].value || 0);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${compact ? 3 : 4.2}" fill="${col}" stroke="#120d0e" stroke-width="1.3"><title>${esc(list[i].label)} : ${list[i].value}/99</title></circle>`;
  }).join("");

  const labels = list.map((ax, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const lx = cx + Math.cos(ang) * (r + pad);
    const ly = cy + Math.sin(ang) * (r + pad);
    const anchor = Math.abs(Math.cos(ang)) < 0.25 ? "middle" : Math.cos(ang) > 0 ? "start" : "end";
    const col = statColor(ax.value || 0);
    const fs1 = compact ? 10.5 : 12;
    const fs2 = compact ? 11.5 : 13.5;
    return `
      <g>
        <title>${esc(ax.label)} : ${ax.value}/99</title>
        <text x="${lx.toFixed(1)}" y="${(ly - (compact ? 2 : 3)).toFixed(1)}" text-anchor="${anchor}" fill="rgba(248,240,227,0.82)" font-size="${fs1}" font-weight="650" letter-spacing="0.04em">${esc(ax.short)}</text>
        <text x="${lx.toFixed(1)}" y="${(ly + (compact ? 11 : 13)).toFixed(1)}" text-anchor="${anchor}" fill="${col}" font-size="${fs2}" font-weight="750" class="num">${ax.value}</text>
      </g>`;
  }).join("");

  const gid = "hx" + Math.random().toString(36).slice(2, 8);
  return `<svg class="hex-svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Graphique radar 6 axes">
    <defs>
      <radialGradient id="${gid}" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.52"/>
        <stop offset="100%" stop-color="${accent}" stop-opacity="0.16"/>
      </radialGradient>
    </defs>
    ${rings}
    ${spokes}
    <polygon points="${polyStr}" fill="url(#${gid})" stroke="${accent}" stroke-width="${compact ? 1.8 : 2.3}" stroke-linejoin="round" />
    ${dots}
    ${labels}
  </svg>`;
}

/**
 * Renders the FIFA Ultimate Team-style Global Player Card + Giant Hexagon Radar.
 */
export function renderGlobalFifaHero(fifa, rpg, totalDurationText) {
  const g = fifa.global;
  const tier = g.tier || { code: "BRONZE", label: "Étincelle", accent: "#ffa45c", badge: "D" };
  return `
  <div class="fifa-hero">
    <div class="fifa-shield tier-${esc(tier.code.toLowerCase())}" style="--tier:${esc(tier.accent)}">
      <div class="fifa-shield-top">
        <div>
          <div class="fifa-ovr num">${g.ovr}</div>
          <div class="fifa-pos">1ʳᵉ ANNÉE</div>
        </div>
        <div class="fifa-badge">${esc(tier.badge)}</div>
      </div>
      <div class="fifa-name">${esc(rpg.hunter_name || "Première année")}</div>
      <div class="fifa-tier-lbl">${esc(tier.label)} · Niv. ${rpg.level}</div>
      <div class="fifa-meta-pills">
        <span>Moy. proj. <strong class="num">${String(g.projected_semester_20).replace(".", ",")}/20</strong></span>
        <span>Série <strong class="num">${rpg.streak_days} j</strong></span>
        <span>Total <strong>${esc(totalDurationText)}</strong></span>
      </div>
      <div class="fifa-stats-strip">
        ${g.axes.map((a) => `
          <div class="fifa-stat-cell" title="${esc(a.label)}">
            <strong class="num" style="color:${statColor(a.value)}">${a.value}</strong>
            <span>${esc(a.short)}</span>
          </div>`).join("")}
      </div>
    </div>

    <div class="fifa-radar-box pan">
      <div class="rang entre" style="margin-bottom:8px">
        <div>
          <h3>Profil de Performance</h3>
          <p class="doux">Six axes calculés à partir de tes exercices, examens, cartes et sessions.</p>
        </div>
        <span class="pill-info">${g.packs_loaded_count}/8 packs solutions</span>
      </div>
      <div class="fifa-radar-body">
        <div class="hex-wrap">${renderHexRadar(g.axes, { size: 286, accent: tier.accent })}</div>
        <ul class="fifa-axis-list">
          ${g.axes.map((a) => `
            <li>
              <div class="rang entre">
                <span><strong>${esc(a.short)}</strong> · ${esc(a.label)}</span>
                <strong class="num" style="color:${statColor(a.value)}">${a.value}/99</strong>
              </div>
              <div class="barre"><i style="width:${a.value}%;background:${statColor(a.value)}"></i></div>
            </li>`).join("")}
        </ul>
      </div>
    </div>
  </div>`;
}

/**
 * Renders one Module FIFA Card (with mini-Hexagon + OVR + projected /20 + weakest axis CTA).
 */
export function renderModuleFifaCard(code, title, examDaysLabel, mf) {
  const tier = mf.tier || { code: "BRONZE", accent: "#ffa45c", badge: "D" };
  const weak = mf.weakest_axis;
  return `
  <article class="fifa-mod-card tier-${esc(tier.code.toLowerCase())}" style="--tier:${esc(tier.accent)}">
    <div class="fifa-mod-bg" style="background-image:url(decors/${esc(code)}_s.webp)"></div>
    <div class="fifa-mod-inner">
      <div class="rang entre" style="align-items:flex-start">
        <div>
          <div class="rang" style="gap:8px">
            <span class="fifa-mod-ovr num" style="color:${esc(tier.accent)}">${mf.ovr}</span>
            <div>
              <strong>${esc(code)}</strong> <span class="doux">Coef ${mf.coef}</span>
              <div class="doux" style="font-size:13px">${esc(examDaysLabel)}</div>
            </div>
          </div>
          <div class="fifa-mod-name">${esc(title)}</div>
        </div>
        <div class="fifa-mod-proj">
          <strong class="num">${String(mf.projected_20).replace(".", ",")}/20</strong>
          <span class="doux">estimé</span>
        </div>
      </div>

      <div class="fifa-mod-hex">
        ${renderHexRadar(mf.axes, { size: 196, accent: tier.accent, compact: true })}
      </div>

      <div class="fifa-mod-foot">
        <div class="doux" style="font-size:13px">
          ${weak ? `Axe prioritaire : <strong style="color:var(--clair)">${esc(weak.label)}</strong> (${weak.value})` : ""}
        </div>
        <div class="rang entre" style="margin-top:8px">
          <span class="doux" style="font-size:13px">${mf.pack_loaded ? "Pack solutions prêt" : "Pack de base"} · ${mf.scenarios_solved} ex.</span>
          <button class="b pt" data-mod-sc="${esc(code)}">Travailler</button>
        </div>
      </div>
    </div>
  </article>`;
}

/**
 * Compact horizontal FIFA banner displayed at the top of a Module's "Parcours & Scénarios" tab.
 */
export function renderModuleFifaBanner(code, mf) {
  if (!mf) return "";
  const tier = mf.tier || { accent: "#ffa45c", label: "Étincelle", badge: "D" };
  const weak = mf.weakest_axis;
  return `
  <div class="pan fifa-mod-banner" style="--tier:${esc(tier.accent)}">
    <div class="fifa-banner-left">
      <div class="rang" style="gap:16px">
        <div class="fifa-ovr-pill">
          <span class="num">${mf.ovr}</span>
          <small>OVR</small>
        </div>
        <div>
          <h3>Profil FIFA — ${esc(code)}</h3>
          <p class="doux">Note projetée : <strong style="color:var(--clair)" class="num">${String(mf.projected_20).replace(".", ",")}/20</strong> · ${esc(tier.label)} · ${mf.scenarios_solved} exercices validés</p>
          ${weak ? `<p style="margin-top:6px;font-size:14px">Point à renforcer en priorité : <strong style="color:var(--feu)">${esc(weak.label)} (${weak.value}/99)</strong></p>` : ""}
        </div>
      </div>
      <div class="fifa-banner-axes">
        ${mf.axes.map((a) => `
          <div class="fifa-mini-ax" title="${esc(a.label)} (${a.solved_count}/${a.available_count || "–"} ex.)">
            <div class="rang entre">
              <span><strong>${esc(a.short)}</strong> ${esc(a.label)}</span>
              <span class="num" style="color:${statColor(a.value)};font-weight:700">${a.value}</span>
            </div>
            <div class="barre"><i style="width:${a.value}%;background:${statColor(a.value)}"></i></div>
          </div>`).join("")}
      </div>
    </div>
    <div class="fifa-banner-hex">
      ${renderHexRadar(mf.axes, { size: 224, accent: tier.accent })}
    </div>
  </div>`;
}

/**
 * Renders recent Focus vs Verification Score bar trend chart.
 */
export function renderTrendChart(trend) {
  if (!trend || !trend.length) {
    return `<p class="doux">Lance quelques sessions pour voir ta courbe de progression Focus vs Score.</p>`;
  }
  const w = 520, h = 150, padL = 28, padR = 12, padT = 16, padB = 26;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const step = plotW / Math.max(1, trend.length);
  const bw = Math.min(26, step * 0.48);

  const grid = [0, 50, 100].map((v) => {
    const y = padT + plotH * (1 - v / 100);
    return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="rgba(248,240,227,0.12)" />
            <text x="${padL - 5}" y="${y + 4}" text-anchor="end" font-size="10" fill="rgba(248,240,227,0.55)">${v}</text>`;
  }).join("");

  const bars = trend.map((s, i) => {
    const cx = padL + step * i + step / 2;
    const fh = plotH * Math.min(1, (s.focus || 0) / 100);
    const fy = padT + plotH - fh;
    const aiDot = s.ai != null
      ? `<circle cx="${cx.toFixed(1)}" cy="${(padT + plotH * (1 - Math.min(1, s.ai / 100))).toFixed(1)}" r="4.2" fill="#8ff0a4" stroke="#120d0e" stroke-width="1.2"><title>${esc(s.module)} (${s.date}) — Score : ${s.ai}%</title></circle>`
      : "";
    return `
      <rect x="${(cx - bw / 2).toFixed(1)}" y="${fy.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(2, fh).toFixed(1)}" rx="4" fill="rgba(255,164,92,0.55)">
        <title>${esc(s.module)} (${s.date}) — Focus ${s.focus}% · ${s.min} min</title>
      </rect>
      ${aiDot}
      <text x="${cx.toFixed(1)}" y="${h - 8}" text-anchor="middle" font-size="10" fill="rgba(248,240,227,0.72)">${esc(s.module.slice(0, 4))}</text>`;
  }).join("");

  return `
    <div style="overflow:auto">
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;max-width:560px;height:auto;display:block">
        ${grid}
        ${bars}
      </svg>
      <div class="rang" style="gap:16px;font-size:13px;margin-top:6px">
        <span class="doux"><i style="display:inline-block;width:10px;height:10px;background:rgba(255,164,92,0.7);border-radius:2px;margin-right:6px"></i>Focus %</span>
        <span class="doux"><i style="display:inline-block;width:10px;height:10px;background:#8ff0a4;border-radius:50%;margin-right:6px"></i>Score vérification %</span>
      </div>
    </div>`;
}
