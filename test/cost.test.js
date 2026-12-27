import test from 'node:test';
import assert from 'node:assert/strict';
import { costs, cheapest, money, SAVED } from '../public/js/cost.js';
test('fees for 1 MB on 27 December 2026', () => {
  const c = costs(SAVED, 1e6);
  assert.ok(Math.abs(c.eth - (8 * 131072 * 2844121 + 2 * 21000 * 43648073) / 1e18 * 1595.61) < 1e-12);
  assert.ok(Math.abs(c.cel / (8574900 * .004001 / 1e6 * .243598) - 1) < .001, 'matches the Celenium gas estimate');
  assert.ok(Math.abs(c.sol - 257 * 5000 / 1e9 * 60.39) < 1e-12);
});
test('a missing chain is left out, and the cheapest depends on size', () => {
  assert.deepEqual(Object.keys(costs({ ...SAVED, cel: null }, 1e4)), ['eth', 'sol']);
  assert.equal(cheapest(costs(SAVED, 1e4)), 'cel'); assert.equal(cheapest(costs(SAVED, 1e6)), 'eth');
});
test('money keeps two digits that matter', () => { assert.equal(money(.0077), '$0.0077'); assert.equal(money(.000147), '$0.00015'); assert.equal(money(.0776), '$0.078'); assert.equal(money(2.5), '$2.50'); });
