import { num } from './feed.js';
// Draws the tape: three lanes of solid blocks that slide into one.
const LEN = { eth: 3.3, cel: 1.5, sol: .26 }, LANE = { eth: -4.7, cel: 0, sol: 4.7 };
const HW = 1.45, RATE = 2.2, GROUND = [223, 226, 222];
// top, right side, front, back facet, left facet, right facet, text
const TINT = {
  eth: [[112, 140, 242], [72, 97, 204], [48, 68, 160], [140, 163, 248], [60, 82, 182], [88, 114, 224], [255, 255, 255]],
  cel: [[146, 78, 252], [112, 38, 226], [84, 20, 184], null, null, null, [255, 255, 255]],
  sol: [[20, 241, 149], [10, 192, 118], [6, 148, 92], null, null, null, [3, 46, 29]]
};
const height = (b) => b.chain === 'eth' ? .95 + b.gas / 100 * 1.15 : b.chain === 'cel' ? .62 + Math.min(1.3, Math.sqrt(b.bytes / 473299)) * .95 : .5;
const clamp = (x) => Math.min(1, Math.max(0, x)), smooth = (p) => p * p * p * (p * (6 * p - 15) + 10);

export class Tape {
  constructor(canvas, { film = false } = {}) {
    this.c = canvas; this.film = film; this.list = []; this.end = 0; this.last = null; this.off = null; this.hits = [];
    this.intro = 0; this.logos = {}; this.over = null; this.held = false;
    // Official logo files, if they have been added to /logos.
    for (const [k, n] of [['eth', 'ethereum'], ['cel', 'celestia'], ['sol', 'solana']]) { const i = new Image(); i.onload = () => { this.logos[k] = i; }; i.src = '/logos/' + n + '.svg'; }
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.visible = true; new IntersectionObserver((e) => { this.visible = e[0].isIntersecting; }).observe(canvas);
    const loop = (now) => { if (this.visible) this.frame(now); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }
  push(blocks) {
    for (const b of blocks) {
      const l = this.last;
      if (l && l.chain !== b.chain) this.end += b.chain === 'sol' || l.chain === 'sol' ? .3 : .05;
      else if (l && b.chain === 'sol' && b.id % 4 === 0) this.end += .2; // a leader has four slots in a row
      this.list.push({ b, lead: !l || l.chain !== b.chain, s: this.end, w: LEN[b.chain], h: height(b) }); this.end += LEN[b.chain] + .12; this.last = b;
    }
  }
  clear() { this.list = []; this.end = 0; this.last = null; this.off = null; }
  replay() { this.intro = 0; }
  frame(now) {
    const dt = Math.min(.1, (now - (this.now || now)) / 1000); this.now = now;
    if (this.list.length) {
      const view = Math.min(this.end, 58);
      if (this.off == null) this.off = this.end - view;
      // Keep pace with real arrivals, easing towards a steady distance from the newest block.
      const ahead = this.end - this.off - 58;
      if (ahead > 60 || this.still.matches) this.off = this.end - view;
      else if (!this.held) this.off += dt * RATE * Math.max(.25, 1 + Math.max(-.75, Math.min(1.2, ahead * .06)));
      this.intro = this.still.matches ? 9 : this.intro + dt;
      while (this.list.length && this.list[0].s + 20 < this.off) this.list.shift();
    }
    this.draw();
  }
  draw() {
    const c = this.c, W = c.offsetWidth, H = c.offsetHeight, d = Math.min(2, devicePixelRatio || 1); if (!W) return;
    if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
    const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); this.hits = [];
    if (!this.list.length) return;
    const small = W < 800, q0 = clamp((this.intro - .8) / 2.4), e = q0 * q0 * (3 - 2 * q0);
    const C = [-13, 11.5, 15], T = this.film ? [3.6, 0, .4] : small ? [6, 0, 0] : [4.6, .6, .6];
    const nrm = (v) => { const l = Math.hypot(...v); return v.map((n) => n / l); };
    const F = nrm([T[0] - C[0], T[1] - C[1], T[2] - C[2]]), R = nrm([-F[2], 0, F[0]]);
    const U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
    const f = small ? W * 1.5 : Math.max(W * 1.02, H * 1.4), ox = W * .5, oy = H * (small ? .5 : .56);
    const pr = (x, y, z) => {
      const a = x - C[0], b = y - C[1], n = z - C[2], D = Math.max(.5, a * F[0] + b * F[1] + n * F[2]);
      return [ox + f * (a * R[0] + b * R[1] + n * R[2]) / D, oy - f * (a * U[0] + b * U[1] + n * U[2]) / D];
    };
    const seam = -20 + e * 21, A = [];
    for (const i of this.list) {
      const x = i.s - this.off - 12; if (x > 58 || x < -13) continue;
      A.push({ ...i, x, z: LANE[i.b.chain] * smooth(clamp((x - seam) / 11)) });
    }
    A.sort((a, b) => b.x - a.x);
    const path = (P) => { P.forEach((v, i) => i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1])); g.closePath(); };
    const fill = (s, ...P) => { g.fillStyle = s; g.beginPath(); path(P); g.fill(); };
    const plane = (o, r, u, draw) => {
      const e = .5, a = pr(...o), b = pr(o[0] + r[0] * e, o[1] + r[1] * e, o[2] + r[2] * e), h = pr(o[0] + u[0] * e, o[1] + u[1] * e, o[2] + u[2] * e), k = .02;
      g.save(); g.transform((b[0] - a[0]) * k, (b[1] - a[1]) * k, (a[0] - h[0]) * k, (a[1] - h[1]) * k, a[0], a[1]); draw(); g.restore();
    };
    const FONT = "px 'Hanken Grotesk', Helvetica, Arial, sans-serif", Z = [0, 0, 1], Y = [0, 1, 0], X = [1, 0, 0];
    // A face carries the chain's logo, when there is one, then its label. Units are 1/100 of a block unit.
    const face = (k, label, o, r, s, color) => plane(o, r, Y, () => {
      let x = 0; const l = this.logos[k];
      if (l) { const h = s * 1.25, w = h * (l.width / l.height || 1); g.drawImage(l, 0, -h + s * .24, w, h); x = w + s * .35; }
      g.font = '600 ' + s + FONT; g.fillStyle = color; g.fillText(label, x, 0);
    });
    const shear = (k) => k === 'sol' ? .3 : 0;
    for (let i = 0; i < 16; i++) {
      const o = .04 + i * .058; g.beginPath();
      for (const b of A) if (b.x < 44) { const l = o * (.75 + b.h * .3), k = shear(b.b.chain); path([pr(b.x - .1 - l, 0, b.z - HW), pr(b.x + b.w, 0, b.z - HW), pr(b.x + b.w, 0, b.z + HW + l * 1.5), pr(b.x - .1 - l - k, 0, b.z + HW + l * 1.5)]); }
      g.fillStyle = 'rgba(20,20,50,.022)'; g.fill();
    }
    for (const b of A) {
      const fog = clamp((b.x - 22) / 34); if (fog >= 1) continue;
      const lift = this.over === b.b.key ? .18 : 0, kc = b.b.chain;
      const mix = (v) => 'rgb(' + v.map((n, i) => Math.round((n + (255 - n) * lift) * (1 - fog) + GROUND[i] * fog)).join() + ')';
      const k = TINT[kc].map((v) => v && mix(v)), q = shear(kc), h = b.h, x0 = b.x, x1 = b.x + b.w, z0 = b.z - HW, z1 = b.z + HW;
      const cut = kc === 'eth' ? .42 : 0, y = h - cut * .75;
      const a = pr(x0, y, z0), B = pr(x1, y, z0), c2 = pr(x1 - q, y, z1), d2 = pr(x0 - q, y, z1), m0 = pr(x0, 0, z0), m1 = pr(x0 - q, 0, z1), m2 = pr(x1 - q, 0, z1);
      fill(k[2], a, d2, m1, m0); fill(k[1], d2, c2, m2, m1);
      g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,' + .45 * (1 - fog) + ')';
      const text = fog < .6;
      if (cut) {
        const A2 = pr(x0 + cut, h, z0 + cut), B2 = pr(x1 - cut, h, z0 + cut), C2 = pr(x1 - cut, h, z1 - cut), D2 = pr(x0 + cut, h, z1 - cut);
        fill(k[3], a, B, B2, A2); fill(k[1], B, c2, C2, B2); fill(k[4], a, d2, D2, A2); fill(k[5], d2, c2, C2, D2); fill(k[0], A2, B2, C2, D2);
        g.beginPath(); path([A2, B2, C2, D2]); g.moveTo(...d2); g.lineTo(...D2); g.stroke();
        if (text) { face('', num(b.b.id), [x0 + .2, .2, z1], X, 52, k[6]); face(kc, 'Ethereum', [x0, .2, z0 + .2], Z, this.logos.eth ? 44 : 52, k[6]); }
        this.hits.push([b.b, [a, A2, B2, B, c2, m2, m1, m0]]);
      } else {
        fill(k[0], a, B, c2, d2);
        g.beginPath(); g.moveTo(...a); g.lineTo(...d2); g.lineTo(...c2); g.stroke();
        if (kc === 'cel') {
          g.strokeStyle = 'rgba(225,205,255,' + .5 * (1 - fog) + ')'; g.beginPath();
          for (let i = 1; i < 4; i++) { const u = x0 + b.w * i / 4; g.moveTo(...pr(u, h, z0)); g.lineTo(...pr(u, h, z1)); g.lineTo(...pr(u, 0, z1)); }
          for (let i = 1; i < 8; i++) { const v = z0 + 2 * HW * i / 8; g.moveTo(...pr(x0, h, v)); g.lineTo(...pr(x1, h, v)); }
          for (let v = h - .37; v > .1; v -= .37) { g.moveTo(...pr(x0, v, z1)); g.lineTo(...pr(x1, v, z1)); }
          g.stroke();
          if (text) face(kc, num(b.b.id), [x0, .16, z0 + .2], Z, this.logos.cel ? 40 : 46, k[6]);
        } else if (text && !b.b.sim && b.lead && b.z > 3.8) face(kc, num(b.b.id), [x0 - .02, .12, z0 + .2], [-q / (2 * HW), 0, 1], 34, k[6]);
        this.hits.push([b.b, [a, B, c2, m2, m1, m0]]);
      }
    }
  }
  at(x, y) {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const P = this.hits[i][1]; let on = false;
      for (let a = 0, b = P.length - 1; a < P.length; b = a++) if ((P[a][1] > y) !== (P[b][1] > y) && x < (P[b][0] - P[a][0]) * (y - P[a][1]) / (P[b][1] - P[a][1]) + P[a][0]) on = !on;
      if (on) return this.hits[i][0];
    }
    return null;
  }
}
