import { CONFIG } from './config.js';
import { Feed, CHAINS, num, size, clock, about } from './feed.js';
import { Tape } from './tape.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const el = (t, cls, text) => { const n = document.createElement(t); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

// Token: nothing shows until a contract address is set in config.js.
$$('[data-ticker]').forEach((n) => { n.textContent = CONFIG.ticker; });
if (CONFIG.ca) $$('[data-ca]').forEach((n) => { n.hidden = false; n.textContent = CONFIG.ca; n.title = 'Copy contract address'; n.onclick = async () => { try { await navigator.clipboard.writeText(CONFIG.ca); n.textContent = 'Address copied'; } catch { n.textContent = CONFIG.ca; } setTimeout(() => { n.textContent = CONFIG.ca; }, 1500); }; });
if (CONFIG.ca && CONFIG.buyUrl) { $$('[data-buy]').forEach((n) => { n.hidden = false; n.href = CONFIG.buyUrl; n.textContent = 'Buy ' + CONFIG.ticker; }); $$('[data-prebuy]').forEach((n) => { n.hidden = true; }); }
if (CONFIG.xUrl) $$('[data-x]').forEach((n) => { n.hidden = false; n.href = CONFIG.xUrl; });

const canvas = $('#tape'), table = $('#rows'), stats = $('#stats');
if (canvas || table || stats) {
  const feed = new Feed(); window.feed = feed;
  const note = () => {
    const bad = Object.keys(feed.errors).map((k) => CHAINS[k].name);
    return feed.mode === 'live' ? (bad.length ? 'Waiting for ' + bad.join(' and ') + '. The other blocks are live.' : 'Live. Blocks join the tape after 12 seconds.')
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
  row('Place on the tape', num(b.position) + (b.late ? ', arrived late' : ''));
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
    $('#none').hidden = !!out.length; $('#none').textContent = src.length ? 'No block on the tape matches that. The tape holds blocks merged since you opened this page.' : 'The first blocks arrive in a few seconds.';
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

// Toly's posts, shown by X itself. The plain links stay if X is blocked.
const posts = $$('[data-post]');
if (posts.length) {
  const io = new IntersectionObserver((e) => {
    if (!e.some((x) => x.isIntersecting)) return; io.disconnect();
    const s = document.createElement('script'); s.src = 'https://platform.twitter.com/widgets.js'; s.async = true;
    s.onload = () => window.twttr.ready((t) => posts.forEach((n) => { const f = n.firstElementChild; t.widgets.createTweet(n.dataset.post, n, { dnt: true, conversation: 'none', align: 'left' }).then((w) => { if (w) f.hidden = true; }); }));
    document.head.append(s);
  }, { rootMargin: '600px' });
  io.observe(posts[0]);
}
