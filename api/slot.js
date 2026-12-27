// Transaction count for one Solana slot. Heavy to fetch, so only on request.
const SOL = [process.env.SOLANA_RPC_URL, 'https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'].filter(Boolean);
export default async function handler(req, res) {
  const n = Number(req.query.n);
  if (!Number.isSafeInteger(n) || n < 1) return res.status(400).json({ error: 'Slot must be a number' });
  for (const u of SOL) {
    try {
      const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(7000), body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getBlock', params: [n, { commitment: 'confirmed', encoding: 'json', transactionDetails: 'signatures', rewards: false, maxSupportedTransactionVersion: 1 }] }) });
      const b = (await r.json()).result;
      if (!b) continue;
      res.setHeader('cache-control', 'public, s-maxage=86400');
      return res.status(200).json({ id: n, tx: b.signatures.length });
    } catch { /* next endpoint */ }
  }
  res.status(502).json({ error: 'Could not read this slot' });
}
