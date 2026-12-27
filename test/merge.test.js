import test from 'node:test';
import assert from 'node:assert/strict';
import { Merger } from '../public/js/merge.js';
const ids = (l) => l.map((b) => b.chain + b.id).join(' ');
test('one order, Ethereum and Celestia before the Solana slot that has seen them', () => {
  const m = new Merger();
  m.add('sol', [{ id: 9, t: 100 }, { id: 10, t: 101 }, { id: 11, t: 101 }]);
  m.add('cel', [{ id: 5, t: 100.8 }]); m.add('eth', [{ id: 1, t: 101 }]);
  const o = m.take(200);
  assert.equal(ids(o), 'sol9 cel5 eth1 sol10 sol11');
  assert.deepEqual(o[3].after, { eth: 1, cel: 5 }); assert.deepEqual(o[0].after, { eth: null, cel: null });
});
test('repeats are ignored and new blocks wait for the cutoff', () => {
  const m = new Merger();
  m.add('sol', [{ id: 1, t: 10 }, { id: 2, t: 20 }]); m.add('sol', [{ id: 1, t: 10 }]);
  assert.equal(ids(m.take(15)), 'sol1'); assert.equal(ids(m.take(15)), ''); assert.equal(ids(m.take(20)), 'sol2');
});
test('a late block goes last and is marked', () => {
  const m = new Merger();
  m.add('sol', [{ id: 1, t: 10 }]); m.take(15); m.add('eth', [{ id: 7, t: 9 }]);
  const [b] = m.take(15); assert.equal(b.late, true); assert.equal(b.position, 2);
});
test('blocks from before the start of the tape never appear', async () => {
  const { Feed } = await import('../public/js/feed.js');
  globalThis.document = { hidden: false }; const real = globalThis.setTimeout; globalThis.setTimeout = () => 0;
  const now = Date.now() / 1000, sol = [60, 50, 40].map((s, i) => ({ id: i, t: now - s })), cel = [90, 55].map((s, i) => ({ id: i, t: now - s }));
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ at: now, eth: [], cel, sol, errors: {} }) });
  const f = new Feed(); await f.poll(); await f.poll(); globalThis.setTimeout = real;
  assert.equal(ids(f.tape), 'sol0 cel1 sol1 sol2');
});
