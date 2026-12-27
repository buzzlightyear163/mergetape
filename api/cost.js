// What each network charges for data right now. The sum is done in public/js/cost.js.
const list = (env, ...d) => [process.env[env], ...d].filter(Boolean);
const ETH = list('ETH_RPC_URL', 'https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org');
const get = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(5000), headers: { accept: 'application/json' } }); if (!r.ok) throw new Error(new URL(u).host + ' ' + r.status); return r.json(); };
async function eth() {
  let err;
  for (const u of ETH) try {
    const one = async (method, params) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(5000) }); const j = await r.json(); if (j.error || !j.result) throw new Error(method + ' ' + (j.error?.message || r.status)); return j.result; };
    const [blob, block] = await Promise.all([one('eth_blobBaseFee', []), one('eth_getBlockByNumber', ['latest', false])]);
    return { blob: parseInt(blob, 16), gas: parseInt(block.baseFeePerGas, 16) };
  } catch (e) { err = e; }
  throw err;
}
const cel = async () => { const p = +(await get('https://api-mainnet.celenium.io/v1/gas/price')).median; if (!(p > 0)) throw new Error('no Celestia gas price'); return { gas: p }; };
async function usd() {
  try {
    const j = await get('https://api.coingecko.com/api/v3/simple/price?ids=ethereum,celestia,solana&vs_currencies=usd');
    const o = { eth: j.ethereum.usd, cel: j.celestia.usd, sol: j.solana.usd }; if (Object.values(o).every((v) => v > 0)) return o;
  } catch { /* use Coinbase */ }
  const [e, c, s] = await Promise.all(['ETH', 'TIA', 'SOL'].map(async (t) => +(await get(`https://api.coinbase.com/v2/prices/${t}-USD/spot`)).data.amount));
  return { eth: e, cel: c, sol: s };
}
export default async function handler(req, res) {
  const [e, c, u] = await Promise.allSettled([eth(), cel(), usd()]), v = (x) => x.status === 'fulfilled' ? x.value : null;
  const errors = [e, c, u].filter((x) => x.status === 'rejected').map((x) => String(x.reason?.message || x.reason).slice(0, 160)), ok = !!v(u);
  res.setHeader('cache-control', ok ? 'public, max-age=0, s-maxage=15, stale-while-revalidate=30' : 'no-store');
  res.status(ok ? 200 : 502).json({ at: Date.now() / 1000, eth: v(e), cel: v(c), sol: { signature: 5000 }, usd: v(u), errors });
}
