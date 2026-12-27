// Newest blocks from three public endpoints, in one small response.
// Cached at the edge for two seconds, so visitors never hit the RPCs directly.
const list = (env, ...d) => [process.env[env], ...d].filter(Boolean);
const ETH = list('ETH_RPC_URL', 'https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org');
const CEL = list('CELESTIA_RPC_URL', 'https://celestia-rpc.publicnode.com', 'https://rpc.celestia.pops.one');
const SOL = list('SOLANA_RPC_URL', 'https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com');
const SLOTS = 180; // about 38 seconds at 0.2 s a slot

async function post(url, body, ms = 5000) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(new URL(url).host + ' ' + r.status);
  return r.json();
}
async function call(url, method, params) {
  const j = await post(url, { jsonrpc: '2.0', id: 1, method, params });
  if (j.error) throw new Error(new URL(url).host + ' ' + method + ': ' + j.error.message);
  return j.result;
}
async function first(urls, fn) {
  let err;
  for (const u of urls) { try { return await fn(u); } catch (e) { err = e; } }
  throw err;
}
async function pool(items, n, fn) {
  const q = [...items];
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); }));
}

const seen = { eth: new Map(), sol: new Map() };
const trim = (m, n) => { while (m.size > n) m.delete(m.keys().next().value); };
const hex = (h) => (h == null ? 0 : parseInt(h, 16));

const ethereum = () => first(ETH, async (u) => {
  const tip = hex(await call(u, 'eth_blockNumber', []));
  const want = [tip - 3, tip - 2, tip - 1, tip];
  await Promise.all(want.filter((n) => n === tip || !seen.eth.has(n)).map(async (n) => {
    const b = await call(u, 'eth_getBlockByNumber', ['0x' + n.toString(16), false]);
    if (b) seen.eth.set(n, { id: n, t: hex(b.timestamp), hash: b.hash, tx: b.transactions.length, gas: Math.round(hex(b.gasUsed) / hex(b.gasLimit) * 1000) / 10, blobs: hex(b.blobGasUsed) / 131072 });
  }));
  trim(seen.eth, 40);
  return want.map((n) => seen.eth.get(n)).filter(Boolean);
});

const celestia = () => first(CEL, async (u) => {
  const r = await fetch(u.replace(/\/$/, '') + '/blockchain', { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(new URL(u).host + ' ' + r.status);
  return (await r.json()).result.block_metas.map((m) => ({
    id: +m.header.height, t: Date.parse(m.header.time.replace(/(\.\d{3})\d*Z/, '$1Z')) / 1000,
    hash: m.block_id.hash, tx: +m.num_txs, bytes: +m.block_size
  })).reverse();
});

const solana = () => first(SOL, async (u) => {
  const c = { commitment: 'confirmed' };
  const tip = await call(u, 'getSlot', [c]);
  const [slots, leaders] = await Promise.all([
    call(u, 'getBlocks', [tip - SLOTS, tip, c]),
    call(u, 'getSlotLeaders', [tip - SLOTS, SLOTS + 1]).catch(() => null)
  ]);
  const opt = { ...c, encoding: 'json', transactionDetails: 'none', rewards: false, maxSupportedTransactionVersion: 1 };
  const stop = Date.now() + 7000;
  // Newest first, so a slow or limited endpoint still gives an unbroken recent run.
  const read = async (s) => {
    if (Date.now() > stop) return;
    try {
      const b = await call(u, 'getBlock', [s, opt]);
      if (b && b.blockTime) seen.sol.set(s, { id: s, t: b.blockTime, hash: b.blockhash, height: b.blockHeight, leader: leaders ? leaders[s - (tip - SLOTS)] : null });
    } catch { /* tried again below */ }
  };
  // A public endpoint sometimes drops a call, so missing slots get two more tries.
  for (let n = 0; n < 3; n++) {
    const missing = slots.filter((s) => !seen.sol.has(s)).reverse();
    if (!missing.length || Date.now() > stop) break;
    if (n) await new Promise((r) => setTimeout(r, 150));
    await pool(missing, n ? 6 : 16, read);
  }
  trim(seen.sol, 600);
  const out = [];
  for (const s of slots.reverse()) { const b = seen.sol.get(s); if (b) out.push(b); else if (out.length) break; }
  if (!out.length) throw new Error('no Solana blocks');
  return out.reverse();
});

export default async function handler(req, res) {
  const names = ['eth', 'cel', 'sol'], start = Date.now();
  const got = await Promise.allSettled([ethereum(), celestia(), solana()]);
  const body = { at: start / 1000, ms: Date.now() - start, errors: {} };
  got.forEach((g, i) => { body[names[i]] = g.status === 'fulfilled' ? g.value : []; if (g.status === 'rejected') body.errors[names[i]] = String(g.reason?.message || g.reason).slice(0, 160); });
  const ok = got.some((g) => g.status === 'fulfilled');
  res.setHeader('cache-control', ok ? 'public, max-age=0, s-maxage=2, stale-while-revalidate=4' : 'no-store');
  res.status(ok ? 200 : 502).json(body);
}
