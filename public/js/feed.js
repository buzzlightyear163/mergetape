import { Merger, HOLD } from './merge.js';
// Polls the block feed and hands out blocks in tape order. Falls back to a
// recording, clearly flagged, if the live feed can't be reached.
export class Feed extends EventTarget {
  constructor() {
    super();
    this.m = new Merger(); this.tape = []; this.mode = 'connecting'; this.fails = 0;
    this.count = { eth: 0, cel: 0, sol: 0 }; this.errors = {}; this.opened = null; this.skew = 0;
  }
  start() { this.poll(); return this; }
  emit(added) { this.dispatchEvent(new CustomEvent('tape', { detail: added })); }
  async poll() {
    try {
      const r = await fetch('/api/blocks', { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error('feed ' + r.status);
      const j = await r.json();
      if (!j.sol.length && !j.eth.length && !j.cel.length) throw new Error('empty feed');
      if (this.mode === 'recorded') { this.reset(); }
      this.fails = 0; this.mode = 'live'; this.errors = j.errors || {};
      this.skew = j.at - Date.now() / 1000;
      const first = this.opened == null;
      if (first) this.opened = Date.now();
      // Start every chain at the same moment, so the first stretch is complete.
      if (first) this.from = Math.max(...['eth', 'cel', 'sol'].filter((c) => j[c].length).map((c) => j[c][0].t));
      for (const c of ['eth', 'cel', 'sol']) this.m.add(c, j[c].filter((b) => b.t >= this.from));
      this.flush();
    } catch (e) {
      if (++this.fails >= 2 && this.mode !== 'recorded') { if (this.tape.length) { this.mode = 'stalled'; this.emit([]); } else this.recorded(); }
    }
    setTimeout(() => this.poll(), document.hidden ? 8000 : this.mode === 'recorded' ? 15000 : 2000);
  }
  flush() {
    const out = this.m.take(Date.now() / 1000 + this.skew - HOLD);
    for (const b of out) this.count[b.chain]++;
    this.tape.push(...out); if (this.tape.length > 3000) this.tape.splice(0, this.tape.length - 3000);
    this.emit(out);
  }
  reset() { this.m = new Merger(); this.tape = []; this.count = { eth: 0, cel: 0, sol: 0 }; this.opened = null; clearInterval(this.rec); this.dispatchEvent(new Event('reset')); }
  recorded() {
    // Ethereum and Celestia: real blocks from 27 December 2026. Solana slots: simulated.
    this.mode = 'recorded'; this.opened = Date.now();
    const t0 = Date.UTC(2026, 11, 27, 9, 36, 59) / 1000;
    const eth = [[150, 24.6, 2], [570, 99, 0], [201, 29, 6], [224, 36.9, 12]], cel = [[6, 146936], [3, 24294], [4, 20411], [3, 14671], [4, 209217], [7, 473299], [3, 29482], [4, 13634], [4, 27943], [5, 21126], [4, 135809], [4, 25772], [4, 184540], [5, 147186], [6, 143889], [5, 159142], [3, 24804]];
    let lap = 0;
    const add = () => {
      const z = lap * 48.02;
      eth.forEach((b, i) => this.m.add('eth', [{ id: 26720815 + i, key: 'eth' + lap + '-' + i, t: t0 + z + i * 12, tx: b[0], gas: b[1], blobs: b[2] }]));
      cel.forEach((b, i) => this.m.add('cel', [{ id: 17190995 + i, key: 'cel' + lap + '-' + i, t: t0 + z + .8 + i * 2.8248, tx: b[0], bytes: b[1] }]));
      this.m.add('sol', Array.from({ length: 240 }, (_, i) => ({ id: i + lap * 240, t: t0 + z + .1 + i * .2, sim: true })));
      lap++;
    };
    add(); add();
    const go = () => { const at = t0 + 40 + (Date.now() - this.opened) / 1000; if (at > t0 + lap * 48 - 20) add(); const out = this.m.take(at); for (const b of out) this.count[b.chain]++; this.tape.push(...out); this.emit(out); };
    go(); this.rec = setInterval(go, 1000);
  }
}
export const CHAINS = {
  eth: { name: 'Ethereum', unit: 'block', url: (b) => 'https://etherscan.io/block/' + b.id, site: 'Etherscan' },
  cel: { name: 'Celestia', unit: 'block', url: (b) => 'https://celenium.io/block/' + b.id, site: 'Celenium' },
  sol: { name: 'Solana', unit: 'slot', url: (b) => 'https://solscan.io/block/' + b.id, site: 'Solscan' }
};
export const num = (n) => Number(n).toLocaleString('en-US');
export const size = (n) => n >= 1e6 ? (n / 1e6).toFixed(2) + ' MB' : Math.round(n / 1e3) + ' KB';
export const clock = (t) => new Date(t * 1000).toISOString().slice(11, 19);
export const about = (b) => b.sim ? 'Simulated slot' : b.chain === 'eth' ? num(b.tx) + ' transactions, ' + b.gas + '% of gas used' : b.chain === 'cel' ? size(b.bytes) + ' of data, ' + num(b.tx) + ' transactions' : b.leader ? 'Leader ' + b.leader.slice(0, 4) + '…' + b.leader.slice(-4) : 'Confirmed slot';
