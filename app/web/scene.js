// Le décor WebGL (9 paysages peints + brume + campement + feu vivant) + Mixeur Soundscape complet.
const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0,1);}`;
const FS = `#version 300 es
precision highp float;out vec4 o;
uniform vec2 R,m;uniform float t,mixv,feu,voile,cote,nuit;uniform sampler2D A,Az,B,Bz,C;uniform vec3 omb;uniform vec2 F;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n(p)*.5+n(p*2.03+7.)*.25+n(p*4.1+3.)*.125+n(p*8.2)*.0625;}
vec2 cov(vec2 u){float r=R.x/R.y,k=16./9.;return r>k?vec2(u.x,(u.y-.42)*k/r+.42):vec2((u.x-.56)*r/k+.56,u.y);}
vec3 vue(sampler2D I,sampler2D Z,vec2 u){u=(u-.5)*.955+.5;float z=texture(Z,u).r;u+=m*(1.-z)*.016-m*.004;z=texture(Z,u).r;
 float ciel=smoothstep(.90,1.,z)*smoothstep(.45,.75,u.y);vec2 d=vec2(fb(u*3.+t*.012)-.47,fb(u*3.+9.-t*.010)-.47)*.012*ciel;
 vec3 c=texture(I,u+d).rgb;float b=fb(vec2(u.x*3.2-t*.018,u.y*7.+t*.004));float br=smoothstep(.42,.78,b)*smoothstep(.18,.75,z)*(1.-smoothstep(.45,.66,u.y));
 vec3 hz=textureLod(I,vec2(u.x,.56),5.).rgb;return mix(c,hz,br*.30);}
void main(){vec2 u=gl_FragCoord.xy/R;vec2 q=cov(u);vec3 c=vue(A,Az,q);if(mixv<1.){float k=smoothstep(0.,1.,mixv*1.7-(1.-u.x)*.7);c=mix(vue(B,Bz,q),c,k);}
 float as=R.x/R.y;vec2 p=vec2((u.x-F.x)*as,u.y-F.y);float vac=.86+.14*n(vec2(t*5.,1.))+.10*(n(vec2(t*13.,4.))-.5);
 float s=.05+.155*feu;float d=length(p*vec2(1.,1.15)-vec2(0,.02));
 vec2 cu=vec2(u.x+m.x*.006,u.y+m.y*.004);vec4 f=texture(C,cu);float e=1.5/R.y;
 float al=f.a;vec3 terre=omb*.42;
 vec2 g=vec2(texture(C,cu+vec2(4.*e,0)).a-texture(C,cu-vec2(4.*e,0)).a,texture(C,cu+vec2(0,4.*e)).a-texture(C,cu-vec2(0,4.*e)).a);
 float bord=clamp(dot(-g,normalize(-p+1e-4)),0.,1.);
 vec3 chaud=vec3(1.,.46,.15);float port=exp(-d*(7.6-3.2*feu));
 terre+=chaud*vac*feu*(port*.34*(.55+.9*f.r)+bord*port*1.5);
 terre+=textureLod(A,vec2(q.x,.62),4.).rgb*clamp(-g.y,0.,1.)*.16*(1.-nuit*.4);
 c+=chaud*vac*feu*exp(-d*5.2)*.24*(1.-al);
 c=mix(c,terre,al);
 if(feu>.01){vec2 k=p/s;k.y+=.04;float w=(fb(vec2(k.x*1.7,k.y*1.35-t*1.75))-.47)*1.15*smoothstep(-.05,.9,k.y);k.x+=w*.72+.07*sin(t*1.3+k.y*2.)*k.y;
  float larg=.36*sqrt(max(k.y+.05,0.))*exp(-pow(max(k.y,0.)*1.05,2.1)*.95)*1.75;float bd=(fb(vec2(k.x*3.6+3.,k.y*2.6-t*2.6))-.45)*.62*smoothstep(.1,1.3,k.y);
  float fl=smoothstep(.0,.20,larg-abs(k.x)-bd)*smoothstep(-.06,.05,k.y)*smoothstep(1.75,.7,k.y+bd);
  float co=smoothstep(.05,.36,larg*.80-abs(k.x)-bd*.7)*smoothstep(1.05,.12,k.y);
  vec3 fc=mix(vec3(.86,.17,.03),vec3(1.,.52,.12),smoothstep(0.,.6,fl));fc=mix(fc,vec3(1.,.86,.50),co);c=mix(c,fc*1.06,fl*min(1.,feu*3.));}
 {vec2 k=p/vec2(.045+.02*feu,.012);float b=exp(-dot(k,k));c+=chaud*b*(.55+.45*n(vec2(p.x*300.,t*1.2)))*(.35+.5*feu);}
 for(int i=0;i<16;i++){float fi=float(i);float vi=.11+.09*h(vec2(fi,2.));float ph=fract(t*vi+h(vec2(fi,5.)));float id=floor(t*vi+h(vec2(fi,5.)));if(h(vec2(fi,id))>.15+feu*.85)continue;
  vec2 ps=vec2((h(vec2(fi,id+3.))-.5)*.05+(n(vec2(ph*3.+fi,t*.3))-.5)*.16*ph+ph*ph*.05,.02+ph*(.16+.30*feu));float dd=length(p-ps);c+=vec3(1.,.55,.2)*smoothstep(.0026,.0004,dd)*(1.-ph)*smoothstep(0.,.08,ph);c+=vec3(1.,.4,.1)*exp(-dd*190.)*.16*(1.-ph);}
 float gx=smoothstep(.70,.02,u.x)*.80*cote;float gy=smoothstep(.42,.0,u.y)*.42*cote;float gt=smoothstep(.80,1.,u.y)*.36;
 c=mix(c,omb,clamp(1.-(1.-gx)*(1.-gy)*(1.-gt),0.,1.));c=mix(c,omb,voile);
 c+=(h(gl_FragCoord.xy+fract(t)*61.)-.5)*.022;o=vec4(c,1);}`;

// Couleur d'ombre de chaque matière (facultatif : les autres prennent OMBRE)
export const OMBRES = { BIN: "#0b1626" };
const OMBRE = "#17121f";
const rgb = (x) => [1, 3, 5].map((i) => parseInt((x || OMBRE).slice(i, i + 2), 16) / 255);
const image = (src) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error(src)); i.src = src; });

function campement(W, H, F) {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), al = ((s) => () => ((s = (s * 16807) % 2147483647) / 2147483647))(4711);
  const y0 = H * (1 - F[1]), fx = W * F[0];
  const sol = (px) => { const d = (px - fx) / H; return y0 + H * (0.004 + 0.10 * Math.max(0, -d - 0.13) ** 1.25 + 0.05 * Math.max(0, d - 0.26) ** 1.4) + Math.sin(px / H * 9) * H * 0.0035 + Math.sin(px / H * 23 + 1) * H * 0.0016; };
  x.fillStyle = "#000"; x.beginPath(); x.moveTo(0, H); for (let p = 0; p <= W; p += 3) x.lineTo(p, sol(p)); x.lineTo(W, H); x.fill();
  for (let i = 0; i < W * 2.2; i++) { const p = al() * W, s = sol(p), b = s + al() ** 1.6 * (H - s), l = H * (0.006 + 0.012 * al()); x.strokeStyle = `rgba(${90 + 165 * al()},0,0,${0.25 + 0.4 * al()})`; x.lineWidth = Math.max(0.7, H / 1000); x.beginPath(); x.moveTo(p, b); x.quadraticCurveTo(p + l * 0.1, b - l * 0.6, p + l * (al() - 0.35), b - l); x.stroke(); }
  x.strokeStyle = "#000"; for (let i = 0; i < W * 0.9; i++) { const p = al() * W; if (Math.abs(p - fx) < H * 0.05) continue; const l = H * (0.005 + 0.017 * al() ** 2.2); x.lineWidth = Math.max(0.7, H / 950); x.beginPath(); x.moveTo(p, sol(p) + 2); x.quadraticCurveTo(p, sol(p) - l * 0.6, p + l * (al() - 0.3) * 0.9, sol(p) - l); x.stroke(); }
  const u = H / 1000;
  x.save(); x.translate(fx, y0 + 3 * u); x.fillStyle = "#000";
  for (const [a, dx] of [[-0.36, -4], [0.34, 5], [0.06, 0]]) { x.save(); x.translate(dx * u, -2 * u); x.rotate(a); x.beginPath(); x.roundRect(-34 * u, -5 * u, 68 * u, 10 * u, 5 * u); x.fill(); x.restore(); }
  for (let i = -3; i <= 3; i++) { x.fillStyle = `rgb(${60 + (i + 3) * 14},0,0)`; x.beginPath(); x.ellipse(i * 15 * u, 7 * u - Math.abs(i) * 1.4 * u, 9 * u, 6.5 * u, 0, 0, 7); x.fill(); }
  x.restore();
  const sx = fx + 118 * u, sy = sol(sx) + 5 * u; x.save(); x.translate(sx, sy); x.scale(u, u); x.fillStyle = "#000";
  x.beginPath(); x.moveTo(-52, 0); x.bezierCurveTo(-50, -14, -42, -22, -32, -25); x.bezierCurveTo(-30, -44, -24, -62, -12, -72); x.bezierCurveTo(-15, -78, -17, -86, -14, -93); x.bezierCurveTo(-10, -106, 7, -109, 14, -98); x.bezierCurveTo(19, -90, 18, -80, 15, -73); x.bezierCurveTo(30, -60, 38, -34, 44, -14); x.bezierCurveTo(48, -6, 56, -2, 62, 2); x.closePath(); x.fill();
  x.strokeStyle = "rgba(200,0,0,.5)"; x.lineWidth = 2; for (const k of [[-6, -68, -16, -30, -24, -4], [8, -66, 10, -34, 6, -2], [17, -60, 27, -34, 30, -4]]) { x.beginPath(); x.moveTo(k[0], k[1]); x.quadraticCurveTo(k[2], k[3], k[4], k[5]); x.stroke(); }
  x.fillStyle = "#000"; x.beginPath(); x.roundRect(70, -34, 30, 38, 10); x.fill(); x.lineWidth = 4; x.strokeStyle = "#000"; x.beginPath(); x.moveTo(82, 4); x.lineTo(112, -86); x.stroke();
  x.restore(); return c;
}

export class Scene {
  constructor(cv) {
    this.cv = cv; this.F = [0.72, 0.15]; this.cible = { feu: 0.25, voile: 0, cote: 1 }; this.v = { feu: 0, voile: 0, cote: 1 }; this.m = [0, 0]; this.mc = [0, 0];
    this.mix = 1; this.nom = null; this.cache = new Map(); this.calme = matchMedia("(prefers-reduced-motion:reduce)").matches;
    const gl = (this.gl = cv.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" }));
    if (!gl) { document.body.classList.add("sans-gl"); return; }
    this.init(); cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.perdu = true; });
    cv.addEventListener("webglcontextrestored", () => { this.perdu = false; this.cache.clear(); this.init(); const n = this.nom; this.nom = null; this.aller(n); });
    addEventListener("resize", () => this.taille()); addEventListener("pointermove", (e) => (this.mc = [e.clientX / innerWidth - 0.5, 0.5 - e.clientY / innerHeight]));
    this.dernier = 0; const b = (t) => { requestAnimationFrame(b); if (document.hidden || this.perdu || t - this.dernier < (this.calme ? 250 : 31)) return; this.dessin(t, Math.min(0.1, (t - this.dernier) / 1000)); this.dernier = t; }; requestAnimationFrame(b);
  }
  init() {
    const gl = this.gl, p = (this.p = gl.createProgram());
    for (const [ty, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const x = gl.createShader(ty); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.linkProgram(p); gl.useProgram(p); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; for (const n of "R m t mixv feu voile cote nuit A Az B Bz C omb F".split(" ")) this.u[n] = gl.getUniformLocation(p, n);
    this.camp = null; this.taille();
  }
  tex(src, mip) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
  taille() {
    const k = Math.min(devicePixelRatio || 1, 1.25, 1920 / Math.max(1, innerWidth)), W = Math.max(2, Math.round(innerWidth * k)), H = Math.max(2, Math.round(innerHeight * k));
    if (this.cv.width === W && this.cv.height === H && this.camp) return; this.cv.width = W; this.cv.height = H; this.gl.viewport(0, 0, W, H);
    clearTimeout(this.tc); this.tc = setTimeout(() => { if (this.camp) this.gl.deleteTexture(this.camp); this.camp = this.tex(campement(W, H, this.F)); }, this.camp ? 160 : 0);
  }
  async decor(n) {
    if (!this.cache.has(n)) this.cache.set(n, Promise.all([image(`decors/${n}.webp`), image(`decors/${n}_z.webp`)]).then(([a, z]) => [this.tex(a, true), this.tex(z)]));
    return this.cache.get(n);
  }
  async aller(n) {
    if (!n || n === this.nom || !this.gl) return; this.nom = n; document.documentElement.style.setProperty("--ombre", OMBRES[n] || OMBRE);
    const d = await this.decor(n); if (this.nom !== n) return; this.b = this.a || d; this.a = d; this.oa = this.oc || rgb(OMBRES[n]); this.ob = rgb(OMBRES[n]); this.mix = this.b === d || this.calme ? 1 : 0;
  }
  regler(c) { Object.assign(this.cible, c); }
  dessin(ms, dt) {
    const gl = this.gl, u = this.u; if (!this.a || !this.camp) return; this.mix = Math.min(1, this.mix + dt / 1.5);
    for (const k in this.v) this.v[k] += (this.cible[k] - this.v[k]) * (1 - Math.exp(-dt * (k === "feu" ? 1.2 : 4)));
    for (const i of [0, 1]) this.m[i] += ((this.calme ? 0 : this.mc[i]) - this.m[i]) * (1 - Math.exp(-dt * 2));
    this.oc = this.oa.map((a, i) => a + (this.ob[i] - a) * this.mix);
    [this.a[0], this.a[1], this.b[0], this.b[1], this.camp].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[["A", "Az", "B", "Bz", "C"][i]], i); });
    gl.uniform2f(u.R, this.cv.width, this.cv.height); gl.uniform2fv(u.m, this.m); gl.uniform2fv(u.F, this.F); gl.uniform1f(u.t, (ms / 1000) % 3600); gl.uniform1f(u.mixv, this.mix); gl.uniform3fv(u.omb, this.oc); gl.uniform1f(u.nuit, this.nom === "SE1" ? 1 : 0);
    for (const k in this.v) gl.uniform1f(u[k], this.v[k]); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

// Mixeur Soundscape 5 canaux procéduraux (Feu, Pluie Chill, Orage, Bruit Brun, Gamma 40 Hz)
export class AmbianceEngine {
  constructor() {
    this.c = null;
    this.gains = {};
    this.levels = { feu: 0, pluie: 0, orage: 0, brun: 0, gamma: 0 };
  }

  _ctx() {
    if (!this.c) this.c = new AudioContext();
    if (this.c.state === "suspended") this.c.resume();
    return this.c;
  }

  _ensure(channel) {
    if (this.gains[channel]) return this.gains[channel];
    const c = this._ctx();
    const g = c.createGain();
    g.gain.value = 0;
    g.connect(c.destination);

    if (channel === "feu") {
      const n = c.sampleRate * 6, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      let r = 0;
      for (let i = 0; i < n; i++) { r = (r + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = r * 1.4; }
      for (let k = 0; k < 95; k++) {
        const p = (Math.random() * (n - 3000)) | 0, a = 0.08 + 0.5 * Math.random() ** 4, l = 60 + Math.random() * 700;
        for (let i = 0; i < l; i++) d[p + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / (l / 5));
      }
      const s = c.createBufferSource(); s.buffer = b; s.loop = true;
      const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 5200;
      s.connect(f).connect(g); s.start();
    } else if (channel === "pluie") {
      // Chill stereo pink rain with soft droplet shimmer
      const n = c.sampleRate * 8, b = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = b.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < n; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.96900 * b2 + w * 0.1538520;
          b3 = 0.86650 * b3 + w * 0.3104856;
          b4 = 0.55000 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.0168980;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.055;
          b6 = w * 0.115926;
        }
        // Subtle raindrops
        for (let k = 0; k < 240; k++) {
          const pos = (Math.random() * (n - 400)) | 0, len = 40 + Math.random() * 140, amp = 0.04 + Math.random() * 0.09;
          for (let i = 0; i < len; i++) d[pos + i] += Math.sin(i * 0.25) * amp * Math.exp(-i / (len * 0.35));
        }
      }
      const s = c.createBufferSource(); s.buffer = b; s.loop = true;
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600;
      const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 180;
      s.connect(hp).connect(lp).connect(g); s.start();
    } else if (channel === "orage") {
      // Deep distant thunder swells
      const n = c.sampleRate * 10, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) {
        last = (last + 0.015 * (Math.random() * 2 - 1)) / 1.015;
        const env = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin((i / c.sampleRate) * 0.42), 3);
        d[i] = last * 3.8 * env;
      }
      const s = c.createBufferSource(); s.buffer = b; s.loop = true;
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 135;
      s.connect(lp).connect(g); s.start();
    } else if (channel === "brun") {
      // Smooth focus brown noise
      const n = c.sampleRate * 6, b = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = b.getChannelData(ch); let last = 0;
        for (let i = 0; i < n; i++) {
          last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
          d[i] = last * 2.2;
        }
      }
      const s = c.createBufferSource(); s.buffer = b; s.loop = true;
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 460;
      s.connect(lp).connect(g); s.start();
    } else if (channel === "gamma") {
      // 40 Hz binaural beats (200 Hz Left, 240 Hz Right — best with headphones)
      const merger = c.createChannelMerger(2);
      const oL = c.createOscillator(), oR = c.createOscillator();
      oL.type = "sine"; oL.frequency.value = 200;
      oR.type = "sine"; oR.frequency.value = 240;
      oL.connect(merger, 0, 0); oR.connect(merger, 0, 1);
      merger.connect(g);
      oL.start(); oR.start();
    }

    this.gains[channel] = g;
    return g;
  }

  set(channel, value) {
    const v = Math.max(0, Math.min(1, Number(value) || 0));
    this.levels[channel] = v;
    if (v === 0 && !this.gains[channel]) return;
    const g = this._ensure(channel);
    const scale = { feu: 0.85, pluie: 0.55, orage: 0.70, brun: 0.45, gamma: 0.09 }[channel] || 0.5;
    g.gain.setTargetAtTime(v * scale, this.c.currentTime, 0.35);
  }

  volume(v) { this.set("feu", v); }

  applyAll(levels) {
    for (const k of ["feu", "pluie", "orage", "brun", "gamma"]) {
      if (levels[k] !== undefined) this.set(k, levels[k]);
    }
  }

  cloche() {
    const c = this._ctx();
    [392, 587.3, 784].forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.32;
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(g).connect(c.destination);
      o.start(t); o.stop(t + 2.5);
    });
  }
}

export const Feu = AmbianceEngine;
