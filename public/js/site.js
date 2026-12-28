import { CONFIG } from './config.js';
import { Feed, CHAINS, num, size, clock, about } from './feed.js';
import { Tape } from './tape.js';
import { costs, cheapest, money, SAVED } from './cost.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const el = (t, cls, text) => { const n = document.createElement(t); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

// Token: nothing shows until a contract address is set in config.js.
$$('[data-ticker]').forEach((n) => { n.textContent = CONFIG.ticker; });
if (CONFIG.ca) $$('[data-ca]').forEach((n) => {
  const label = document.createElement('b'), text = document.createElement('span'); label.textContent = 'CA'; text.textContent = CONFIG.ca;
  n.replaceChildren(label, text); n.hidden = false; n.title = 'Copy contract address';
  n.onclick = async () => { try { await navigator.clipboard.writeText(CONFIG.ca); label.textContent = 'Copied'; } catch { getSelection().selectAllChildren(text); } setTimeout(() => { label.textContent = 'CA'; }, 1500); };
});
if (CONFIG.ca && CONFIG.buyUrl) { $$('[data-buy]').forEach((n) => { n.hidden = false; n.href = CONFIG.buyUrl; n.textContent = 'Buy ' + CONFIG.ticker; }); $$('[data-prebuy]').forEach((n) => { n.hidden = true; }); }
if (CONFIG.xUrl) $$('[data-x]').forEach((n) => { n.hidden = false; n.href = CONFIG.xUrl; });

const canvas = $('#tape'), table = $('#rows'), stats = $('#stats');
if (canvas || table || stats) {
  const feed = new Feed(); window.feed = feed;
  const note = () => {
    const bad = Object.keys(feed.errors).map((k) => CHAINS[k].name);
    return feed.mode === 'live' ? (bad.length ? 'Waiting for ' + bad.join(' and ') + '. The other blocks are live.' : 'Live. Blocks join the line after 12 seconds.')
      : feed.mode === 'recorded' ? 'Live feed unreachable. Playing Ethereum and Celestia blocks from 27 December 2026. Solana slots are simulated.'
        : feed.mode === 'stalled' ? 'Live feed paused. Trying again.' : 'Connecting to three chains.';
  };
  const show = () => $$('[data-state]').forEach((n) => { n.textContent = note(); });
  show(); feed.addEventListener('tape', show);
  if (canvas) hero(feed); if (stats) counters(feed); if (table) explorer(feed);
  feed.start();
}

function details(b, box) {
  const c = CHAINS[b.chain]; box.replaceChildren(); box.hidden = false;
  const h = el('h3'); h.append(el('span', 'dot ' + b.chain), document.createTextNode(b.sim ? 'Simulated Solana slot' : c.name + ' ' + num(b.id))); box.append(h);
  const dl = el('dl'), row = (k, v) => { const d = el('dd', '', v); dl.append(el('dt', '', k), d); return d; };
  row('Place in the line', num(b.position) + (b.late ? ', arrived late' : ''));
  row('Block time', clock(b.t) + ' UTC');
  if (b.chain === 'eth') { row('Transactions', num(b.tx)); row('Gas used', b.gas + '%'); row('Data blobs', num(b.blobs)); }
  if (b.chain === 'cel') { row('Transactions', num(b.tx)); row('Data posted', size(b.bytes)); }
  if (b.chain === 'sol') {
    if (b.leader) row('Leader', b.leader.slice(0, 6) + '…' + b.leader.slice(-6));
    if (!b.sim) { const d = row('Transactions', 'Counting'); fetch('/api/slot?n=' + b.id).then((r) => r.ok ? r.json() : Promise.reject()).then((j) => { d.textContent = num(j.tx); }).catch(() => { d.textContent = 'Not available'; }); }
    row('After Ethereum', b.after.eth ? num(b.after.eth) : 'Not seen yet'); row('After Celestia', b.after.cel ? num(b.after.cel) : 'Not seen yet');
  }
  if (b.hash) row('Hash', b.hash.slice(0, 10) + '…' + b.hash.slice(-8));
  box.append(dl);
  if (!b.sim) { const a = el('a', 'btn main', 'View on ' + c.site); a.href = c.url(b); a.target = '_blank'; a.rel = 'noopener'; box.append(a); }
  const x = el('button', 'x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.onclick = () => { box.hidden = true; box.dispatchEvent(new Event('closed')); }; box.append(x);
}

function hero(feed) {
  const film = canvas.dataset.film != null, tape = new Tape(canvas, { film }), box = $('#card'); window.tape = tape;
  feed.addEventListener('tape', (e) => tape.push(e.detail)); feed.addEventListener('reset', () => tape.clear());
  $$('[data-replay]').forEach((n) => { n.onclick = () => tape.replay(); });
  if (film) { const go = () => { tape.replay(); document.body.classList.remove('on'); void document.body.offsetWidth; document.body.classList.add('on'); }; addEventListener('keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); go(); } }); canvas.onclick = go; feed.addEventListener('tape', () => document.body.classList.add('on'), { once: true }); return; }
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return tape.at(e.clientX - r.left, e.clientY - r.top); };
  const stage = $('.hero');
  stage.addEventListener('pointermove', (e) => { const b = e.target.closest('a,button,.card') ? null : pos(e); tape.over = b && b.key; stage.style.cursor = b ? 'pointer' : ''; });
  stage.addEventListener('pointerleave', () => { tape.over = null; });
  stage.addEventListener('click', (e) => { if (e.target.closest('a,button,.card')) return; const b = pos(e); if (b) { details(b, box); $('.key').style.visibility = 'hidden'; } });
  box.addEventListener('closed', () => { $('.key').style.visibility = ''; });
}

// Live price of posting data, the reason for a meta blockchain in the first place.
if ($('#meter')) meter();
function meter() {
  const label = { 10000: '10 KB', 100000: '100 KB', 1000000: '1 MB' }; let bytes = 1e6, data = null, at = null;
  const draw = () => {
    if (!data) return;
    const c = costs(data, bytes), keys = Object.keys(c), low = cheapest(c), top = Math.max(...Object.values(c));
    if (!low) return;
    $('#low-name').textContent = CHAINS[low].name; $('#low-size').textContent = label[bytes]; $('#low-cost').textContent = money(c[low]);
    for (const k of ['eth', 'cel', 'sol']) {
      const row = $('#m-' + k), on = keys.includes(k); row.classList.toggle('low', k === low);
      $('.fill', row).style.width = on ? Math.max(3, c[k] / top * 100) + '%' : '0';
      $('.cost', row).textContent = on ? money(c[k]) : 'Not available';
      const x = on ? c[k] / c[low] : 0; $('.times', row).textContent = k === low ? 'Cheapest now' : !on ? 'No price right now' : x < 1.05 ? 'About the same' : (x < 10 ? x.toFixed(1) : num(Math.round(x))) + ' times the price';
    }
    const h = costs(data, 1e6), hl = cheapest(h), n = $('#now'); n.hidden = false; $('#now-text').textContent = 'Cheapest for 1 MB now: ' + CHAINS[hl].name + ', ' + money(h[hl]); $('.dot', n).className = 'dot ' + hl;
    $('#cost-state').textContent = data.saved ? 'Live prices unreachable. Showing fees from 27 December 2026.' : 'Live. Updated ' + clock(at) + ' UTC.';
  };
  $$('[data-size]').forEach((n) => { n.onclick = () => { bytes = +n.dataset.size; $$('[data-size]').forEach((m) => m.setAttribute('aria-pressed', m === n)); draw(); }; });
  const load = async () => {
    try { const r = await fetch('/api/cost', { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw 0; const j = await r.json(); if (!j.usd || !(j.eth || j.cel)) throw 0; data = j; at = j.at; } catch { if (!data) data = SAVED; }
    draw(); setTimeout(load, document.hidden ? 60000 : 20000);
  };
  load();
}

function counters(feed) {
  const put = () => { const c = feed.count; $('#n-all').textContent = num(c.eth + c.cel + c.sol); for (const k of ['eth', 'cel', 'sol']) $('#n-' + k).textContent = num(c[k]); };
  feed.addEventListener('tape', put); put();
}

function explorer(feed) {
  const max = +table.dataset.max; let only = '', find = '', paused = false, snap = null; const box = $('#card');
  const draw = () => {
    if (table.contains(document.activeElement) && document.activeElement.matches('button:focus-visible')) return; // keep keyboard focus in place
    const src = paused ? snap : feed.tape, out = [];
    for (let i = src.length - 1; i >= 0 && out.length < max; i--) { const b = src[i]; if (only && b.chain !== only) continue; if (find && !String(b.id).includes(find) && !(b.hash || '').toLowerCase().includes(find)) continue; out.push(b); }
    if (table.dataset.mix != null) { // front page: a few from each chain, still in tape order
      out.length = 0; const left = { eth: 2, cel: 4, sol: 4 };
      for (let i = src.length - 1; i >= 0 && out.length < max; i--) if (left[src[i].chain]-- > 0) out.push(src[i]);
    }
    $('#none').hidden = !!out.length; $('#none').textContent = src.length ? 'No block in the list matches that. It holds blocks merged since you opened this page.' : 'The first blocks arrive in a few seconds.';
    table.replaceChildren(...out.map((b) => {
      const c = CHAINS[b.chain], tr = el('tr', b.chain + '-row'), td = (cls, t) => { const n = el('td', cls, t); tr.append(n); return n; };
      td('pos', num(b.position)); td('ch').append(el('span', 'dot ' + b.chain), document.createTextNode(c.name));
      const bt = el('button', '', b.sim ? 'Simulated' : num(b.id)); bt.type = 'button'; bt.onclick = () => details(b, box); td('nr').append(bt);
      td('tm tm-c', clock(b.t)); td('ab', about(b)); const l = td('ln r'); if (!b.sim) { const a = el('a', '', c.site); a.href = c.url(b); a.target = '_blank'; a.rel = 'noopener'; l.append(a); }
      return tr;
    }));
  };
  $$('[data-only]').forEach((n) => { n.onclick = () => { only = n.dataset.only; $$('[data-only]').forEach((m) => m.setAttribute('aria-pressed', m === n)); draw(); }; });
  const p = $('#pause'); if (p) p.onclick = () => { paused = !paused; snap = [...feed.tape]; p.setAttribute('aria-pressed', paused); p.textContent = paused ? 'Resume' : 'Pause'; draw(); };
  const s = $('#find'); if (s) s.oninput = () => { find = s.value.trim().toLowerCase().replace(/[, ]/g, ''); draw(); };
  feed.addEventListener('tape', () => { if (!paused) draw(); }); draw();
}

// Toly's posts, shown in X's own embed. If X is blocked, the card below it shows the same post as text.
for (const n of $$('[data-post]')) {
  const f = n.querySelector('iframe');
  addEventListener('message', (e) => {
    if (e.origin !== 'https://platform.twitter.com' || e.source !== f.contentWindow) return;
    // Any message means X loaded. Off screen it holds back its height, so start from the text card's.
    if (!n.classList.contains('ready')) { f.style.height = n.offsetHeight + 90 + 'px'; n.classList.add('ready'); }
    const m = e.data?.['twttr.embed']; const h = m?.method === 'twttr.private.resize' && m.params?.[0]?.height;
    if (h > 80) f.style.height = h + 'px';
  });
  f.src = f.src; // the first size message may have come before this script ran
  fetch('/api/tweet?id=' + n.dataset.post).then((r) => (r.ok ? r.json() : null)).then((t) => {
    if (!t) return; n.querySelector('p').textContent = t.text; n.querySelector('span').textContent = t.date;
  }).catch(() => {});
}
