// Lowest network fee for posting `bytes` of data on each chain, in US dollars. No tips.
export function costs(d, bytes) {
  const out = {};
  if (d.eth) { // blobs of 131,072 bytes, 126,976 of them usable, at most six in a transaction
    const blobs = Math.ceil(bytes / 126976), txs = Math.ceil(blobs / 6);
    out.eth = (blobs * 131072 * d.eth.blob + txs * 21000 * d.eth.gas) / 1e18 * d.usd.eth;
  }
  if (d.cel) { // shares of 512 bytes at 8 gas a byte, plus a fixed part
    const shares = 1 + Math.ceil(Math.max(0, bytes - 478) / 482);
    out.cel = (shares * 512 * 8 + 75700) * d.cel.gas / 1e6 * d.usd.cel;
  }
  if (d.sol) out.sol = Math.ceil(bytes / 3900) * d.sol.signature / 1e9 * d.usd.sol; // transactions of 4,096 bytes, one signature each
  return out;
}
export const cheapest = (c) => Object.keys(c).sort((a, b) => c[a] - c[b])[0];
export const money = (n) => n >= 1 ? '$' + n.toFixed(2) : n >= .1 ? '$' + n.toFixed(3) : '$' + n.toFixed(Math.min(8, 1 - Math.floor(Math.log10(n))));
// Real fees and prices from 27 December 2026, used only if the live ones can't be read.
export const SAVED = { saved: true, eth: { blob: 2844121, gas: 43648073 }, cel: { gas: .004001 }, sol: { signature: 5000 }, usd: { eth: 1595.61, cel: .243598, sol: 60.39 } };
