# Merge Tape

Three chains. One history.

A working prototype of the meta blockchain Anatoly Yakovenko proposed on
[12 May 2025](https://x.com/toly/status/1921938656924737602). It reads new blocks from
Ethereum, Celestia and Solana and puts them in one order. It also shows which chain is
cheapest to post data on right now.

- `api/blocks.js` reads the three public RPC endpoints and returns the newest blocks.
- `public/js/merge.js` is the ordering rule. `npm test` checks it.
- `api/cost.js` and `public/js/cost.js` work out the cost meter.
- `public/js/tape.js` draws the tape.
- `public/js/config.js` holds the ticker, contract address and links.

Optional environment variables: `ETH_RPC_URL`, `CELESTIA_RPC_URL`, `SOLANA_RPC_URL`.

It is not a blockchain, has no consensus and posts nothing on chain. Not affiliated with
Anatoly Yakovenko, Solana, Ethereum or Celestia.
