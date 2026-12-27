// The ordering rule, after Toly's follow-up post: a Solana transaction names the
// last Ethereum and Celestia blocks it has seen, so it must come after them.
// Here the reference is worked out from block times. Nothing is posted on chain.
export const HOLD = 12; // seconds a block waits, so slower feeds can catch up
const RANK = { eth: 0, cel: 1, sol: 2 };
export const compare = (a, b) => a.t - b.t || RANK[a.chain] - RANK[b.chain] || a.id - b.id;

export class Merger {
  constructor() { this.waiting = []; this.known = new Set(); this.position = 0; this.last = { eth: null, cel: null }; this.end = -Infinity; }
  add(chain, blocks) {
    for (const b of blocks) {
      const key = b.key || chain + b.id;
      if (this.known.has(key)) continue;
      this.known.add(key); this.waiting.push({ ...b, chain, key });
    }
  }
  // Everything older than `cutoff` joins the tape. The order never changes afterwards.
  take(cutoff) {
    this.waiting.sort(compare);
    let n = 0; while (n < this.waiting.length && this.waiting[n].t <= cutoff) n++;
    return this.waiting.splice(0, n).map((b) => {
      b.position = ++this.position;
      if (b.t < this.end) b.late = true; else this.end = b.t;
      if (b.chain === 'sol') b.after = { eth: this.last.eth, cel: this.last.cel };
      else this.last[b.chain] = b.id;
      return b;
    });
  }
}
