'use strict';
{
/* =========================================================
   FACEIT Played-With Finder
   ========================================================= */
const START = 1388534400;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const store = {
  get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k,v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
};
const S = {
  me:null, game:'cs2', matches:[], byId:new Map(), index:new Map(), sel:null, token:0, statLimit:120, tab:'top', active:-1, rows:[],
  f:{ side:'all', res:'all', map:'all' }, sort:{ key:'date', dir:-1 }, open:new Set(),
  stats:new Map(Object.entries(store.get('ftf:stats') || {})),
  elo:[], eloBy:new Map(), eloOk:true, life:null, eloRange:'all', mapSort:{ key:'n', dir:-1 },
};

/* ---------- formatting ---------- */
let toastT;
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2800); }
const announce = msg => { $('#live').textContent = msg; };
const fmtDate = t => t ? new Date(t * 1000).toLocaleDateString(undefined, { day:'numeric', month:'short', year:'numeric' }) : '—';
const fmtShort = t => t ? new Date(t * 1000).toLocaleDateString(undefined, { day:'numeric', month:'short', year:'2-digit' }) : '—';
const pct = v => v == null || isNaN(v) ? '—' : Math.round(v) + '%';
const f2 = v => v == null || isNaN(v) ? '—' : (+v).toFixed(2);
const f1 = v => v == null || isNaN(v) ? '—' : (+v).toFixed(1);
const sgn = v => v == null || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(Math.round(v));
const cls = v => v > 0 ? 'up' : v < 0 ? 'down' : '';
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
function avatar(name, url, size = '', id = '') {
  const ini = esc((String(name).replace(/[^\p{L}\p{N}]/gu, '') || '?').slice(0, 2).toUpperCase());
  return `<span ${id ? `id="${id}" ` : ''}class="av ${size}" aria-hidden="true" style="background:hsl(${hue(name)} 40% 32%)">${url ? `<img src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ini}</span>`;
}
const LV = [0, 500, 750, 900, 1050, 1200, 1350, 1530, 1750, 2000];
const levelOf = e => { for (let i = 9; i >= 1; i--) if (e > LV[i]) return i + 1; return 1; };
const lvColor = l => l >= 10 ? '#fe1f00' : l >= 8 ? '#ff6309' : l >= 4 ? '#ffc800' : l >= 2 ? '#1ce400' : '#eeeeee';
const lvBadge = (l, size = '') => l ? `<span class="lvl ${size}" style="color:${lvColor(l)}" title="Level ${l}" aria-label="Level ${l}">${l}</span>` : '';
const roomUrl = id => S.byId.get(id)?.u || `https://www.faceit.com/en/${S.game}/room/${encodeURIComponent(id)}`;
const ICON = {
  star:'<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  up:'<path d="M4 17l6-6 4 4 6-7M14 8h6v6"/>',
  down:'<path d="M4 7l6 6 4-4 6 7M14 16h6v-6"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  skull:'<path d="M12 3a8 8 0 0 0-8 8c0 2.6 1.3 4.2 3 5.2V20h10v-3.8c1.7-1 3-2.6 3-5.2a8 8 0 0 0-8-8z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/>',
  target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
  swords:'<path d="M4 4l9 9M4 4h4M4 4v4M20 4l-9 9M20 4h-4M20 4v4M7 17l-3 3M17 17l3 3M9 15l-2 2M15 15l2 2"/>',
  people:'<circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.5c2.8 0 5 2 5 5"/>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  ext:'<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
};
const icon = (n, c = '') => `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

/* ---------- API ---------- */
async function api(p, params = {}) {
  const q = new URLSearchParams(params).toString();
  const url = '/api/faceit?p=' + p + (q ? '&' + q : '');
  for (let i = 0; i < 5; i++) {
    let r;
    try { r = await fetch(url); }
    catch { throw new Error('Could not reach the server. Check your connection and try again.'); }
    if (r.status === 429) { await sleep(1500 * (i + 1)); continue; }
    if (r.status >= 500 && i < 2) { await sleep(800 * (i + 1)); continue; }   // brief outage: try again
    if (r.status === 404) return null;
    if (!r.ok) {
      const body = await r.json().catch(() => ({}));
      if (body.error === 'invalid_token' || r.status === 401) throw new Error('FACEIT does not recognise the site\'s API key. Set a Server side key as FACEIT_API_KEY in Vercel and redeploy.');
      throw new Error('FACEIT API error ' + r.status + (body.error ? ': ' + (body.error_description || body.error) : ''));
    }
    return r.json();
  }
  throw new Error('FACEIT is rate-limiting us. Wait a minute and try again.');
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function parseInput(raw) {
  const s = (raw || '').trim(); if (!s) return null;
  const m = s.match(/faceit\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?players(?:-modal)?\/([^\/?#\s]+)/i);
  if (m) return { kind:'nickname', value: decodeURIComponent(m[1]), link:true };
  if (UUID.test(s)) return { kind:'id', value:s };
  return { kind:'text', value:s };
}
const resolvePlayer = p => p.kind === 'id' ? api('players/' + encodeURIComponent(p.value)) : api('players', { nickname: p.value });

/* ---------- Match history (official API) ---------- */
function compact(m) {
  const team = f => { const t = m.teams?.[f] || {}; return { i: t.team_id || f, n: t.nickname || t.name || f, p: (t.players || []).map(x => [x.player_id, x.nickname]) }; };
  return { id:m.match_id, t:m.started_at || m.finished_at || 0, c:m.competition_name || m.game_mode || '', u:(m.faceit_url || '').replace('{lang}', 'en'),
           w:m.results?.winner || '', a:team('faction1'), b:team('faction2'), ct:m.competition_type || '', gm:m.game_mode || '' };
}
async function fetchHistory(pid, game, from, onProg) {
  const seen = new Set(), out = [];
  let to = Math.floor(Date.now() / 1000) + 3600;
  for (;;) {
    const d = await api(`players/${pid}/history`, { game, from, to, offset:0, limit:100 });
    const items = d?.items || []; let added = 0;
    for (const m of items) if (!seen.has(m.match_id)) { seen.add(m.match_id); out.push(compact(m)); added++; }
    onProg(out.length);
    if (items.length < 100 || !added) break;
    const min = Math.min(...items.map(m => m.started_at || m.finished_at || to));
    if (!(min < to)) break;
    to = min;
  }
  return out;
}

/* FACEIT's own "5v5" total counts matchmaking + hubs (clubs); tournaments and other modes are listed separately. */
function matchCount() {
  let queue = 0, hub = 0, champ = 0, other = 0;
  for (const m of S.matchesAll || S.matches) {
    const five = !m.gm || m.gm === '5v5';
    if (five && m.ct === 'matchmaking') queue++;
    else if (five && m.ct === 'hub') hub++;
    else if ((five || m.gm === '5v5 League') && m.ct === 'championship') champ++;
    else if (five && !m.ct) queue++;          // unknown type: treat as queue
    else other++;
  }
  return { queue, hub, champ, other, main: queue + hub, all: (S.matchesAll || S.matches).length };
}
const isMain = m => (!m.gm || m.gm === '5v5') && (!m.ct || m.ct === 'matchmaking' || m.ct === 'hub');
const typeTag = m => isMain(m) ? '' : ` <span class="tag tour">${m.gm && m.gm !== '5v5' && m.gm !== '5v5 League' ? esc(m.gm) : 'Tournament'}</span>`;
function countLine() {
  const c = matchCount(), extra = [];
  if (c.champ) extra.push(`${c.champ.toLocaleString()} tournament`);
  if (c.other) extra.push(`${c.other.toLocaleString()} other`);
  return `${c.main.toLocaleString()} matchmaking and club matches${extra.length ? ' · ' + extra.join(' · ') : ''}`;
}

/* ---------- Elo history (faceit.com stats endpoint) ---------- */
const num = v => v == null || v === '' ? null : +v;
function eloRec(x) {
  return { key: x.matchId + '#' + (x.matchRound || 1), m: x.matchId, t: Math.round((x.date || x.created_at || 0) / 1000),
    e: num(x.elo), d: num(x.elo_delta), w: x.i10 === '1' ? 1 : 0, k: +x.i6 || 0, a: +x.i7 || 0, dd: +x.i8 || 0, hs: +x.i13 || 0,
    adr: num(x.c10), kd: num(x.c2), kr: num(x.c3), mvp: +x.i9 || 0, k3: +x.i14 || 0, k4: +x.i15 || 0, k5: +x.i16 || 0,
    map: String(x.i1 || '').replace(/^de_/, ''), r: +x.i12 || 0, pre: !!x.premade, mode: x.gameMode || '' };
}
async function fetchElo(pid, game, known, onProg) {
  // FACEIT caps page offsets at 200, so page backwards in time with `to` (ms) instead.
  const out = [], seen = new Set();
  let to = null;
  for (let i = 0; i < 200; i++) {
    let d;
    try { d = await api(`stats/v1/stats/time/users/${pid}/games/${game}`, to ? { page:0, size:100, to } : { page:0, size:100 }); }
    catch (e) { if (!out.length) throw e; break; }   // keep what we already have
    if (!Array.isArray(d) || !d.length) break;
    let hit = false, added = 0, oldest = Infinity;
    for (const x of d) {
      const r = eloRec(x); oldest = Math.min(oldest, x.date || x.created_at || Infinity);
      if (known.has(r.key)) { hit = true; continue; }
      if (!seen.has(r.key)) { seen.add(r.key); out.push(r); added++; }
    }
    onProg?.(out.length);
    if (hit || d.length < 100 || !added || !isFinite(oldest)) break;
    to = oldest - 1;
  }
  return out;
}
/* Elo change over a period = elo at the end minus elo just before the period (includes FACEIT adjustments). */
function eloDiff(rows, fromIdx) {
  const withE = S.elo.filter(x => x.e != null); if (!withE.length || !rows.length) return null;
  const startT = rows[0].t, end = [...rows].reverse().find(x => x.e != null); if (!end) return null;
  const before = [...withE].reverse().find(x => x.t < startT);
  if (before) return end.e - before.e;
  const first = rows.find(x => x.e != null); return first ? end.e - first.e + (first.d || 0) : null;
}
function agg(rs) {
  const n = rs.length; if (!n) return null;
  let w = 0, k = 0, d = 0, hs = 0, adr = 0, adrN = 0, r = 0, elo = 0, eloN = 0;
  for (const x of rs) { w += x.w; k += x.k; d += x.dd; hs += x.hs; if (x.adr) { adr += x.adr; adrN++; } r += x.r || 0; if (x.d != null) { elo += x.d; eloN++; } }
  return { n, w, l: n - w, wr: 100 * w / n, kd: k / Math.max(1, d), adr: adrN ? adr / adrN : null, hsp: k ? 100 * hs / k : null, kr: r ? k / r : null, elo: eloN ? elo : null };
}

/* ---------- Fuzzy matching ---------- */
const LEET = {'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','8':'b','9':'g','@':'a','$':'s','!':'i','|':'l','€':'e'};
const CYR = {'а':'a','е':'e','о':'o','р':'p','с':'c','у':'y','х':'x','к':'k','м':'m','т':'t','в':'b','н':'h','і':'i','ј':'j','ѕ':'s'};
const base = s => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[а-яіјѕ]/g, c => CYR[c] || c);
const norm = s => base(s).replace(/[0-9@$!|€]/g, c => LEET[c] || c).replace(/[^a-z0-9]/g, '');
const plain = s => base(s).replace(/[^a-z0-9]/g, '');
function lev(a, b) {
  if (a === b) return 0; const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length:n + 1 }, (_, i) => i), cur = new Array(n + 1);
  for (let i = 1; i <= m; i++) { cur[0] = i;
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    [prev, cur] = [cur, prev]; }
  return prev[n];
}
function sim(q, n) {
  if (!q || !n) return 0;
  if (n === q) return 1;
  if (n.startsWith(q)) return .9 + .08 * q.length / n.length;
  if (n.includes(q)) return .78 + .12 * q.length / n.length;
  if (q.length < 3) return 0;
  let best = 1 - lev(q, n) / Math.max(q.length, n.length);
  if (n.length > q.length) for (let L = q.length - 1; L <= q.length + 1; L++)
    for (let k = 0; k + L <= n.length; k++) { const s = .85 * (1 - lev(q, n.substr(k, L)) / Math.max(q.length, L)); if (s > best) best = s; }
  let j = 0; for (const ch of n) if (ch === q[j]) j++;
  if (j === q.length) best = Math.max(best, .55 + .25 * q.length / n.length);
  return best;
}
function score(query, e) {
  const qa = norm(query), qb = plain(query); let b = 0, name = e.nick;
  for (const [n, nn, pn] of e.keys) { const s = Math.max(sim(qa, nn), sim(qb, pn)); if (s > b) { b = s; name = n; } }
  return [b, name];
}

/* ---------- Index of everyone ---------- */
const won = m => m.w ? m.w === m.mine : null;
function rec(games) { let w = 0, l = 0; for (const g of games) { const r = won(g.m); if (r === true) w++; else if (r === false) l++; } return [w, l]; }
const eloSum = games => { let s = 0, n = 0; for (const g of games) { const d = S.eloBy.get(g.m.id)?.d; if (d != null) { s += d; n++; } } return n ? s : null; };
function buildIndex() {
  const old = S.index, idx = new Map(), me = S.me.id;
  S.matchesAll = S.matchesAll || S.matches;
  S.matches = S.matchesAll.filter(isMain);
  S.byIdAll = new Map(S.matchesAll.map(m => [m.id, m]));
  S.byId = S.byIdAll;                         // room links etc. for every match
  for (const m of S.matchesAll) {              // played-with: every match type, tournaments included
    const inA = m.a.p.some(x => x[0] === me), inB = m.b.p.some(x => x[0] === me);
    if (!inA && !inB) continue;
    m.mine = inA ? 'faction1' : 'faction2';
    for (const [f, t] of [['faction1', m.a], ['faction2', m.b]]) for (const [id, nick] of t.p) {
      if (id === me) continue;
      let e = idx.get(id);
      if (!e) { e = { id, names:new Map(), games:[], last:0, nick, avatar: old.get(id)?.avatar, prof: old.get(id)?.prof, life: old.get(id)?.life }; idx.set(id, e); }
      e.names.set(nick, Math.max(e.names.get(nick) || 0, m.t));
      e.games.push({ m, team: f === m.mine });
      if (m.t >= e.last) { e.last = m.t; e.nick = nick; }
    }
  }
  for (const e of idx.values()) {
    e.keys = [...e.names.keys()].map(n => [n, norm(n), plain(n)]);
    e.games.sort((x, y) => y.m.t - x.m.t);
    const tm = e.games.filter(g => g.team), vs = e.games.filter(g => !g.team);
    e.with = tm.length; e.vs = vs.length;
    [e.tw, e.tl] = rec(tm); [e.vw, e.vl] = rec(vs);
    e.first = e.games.at(-1).m.t;
  }
  S.index = idx;
  joinElo();
}
function joinElo() {
  S.eloAll = S.eloAll || S.elo;
  // Excluded match types never carry elo, but never drop a row that changed elo, just in case.
  S.elo = S.eloAll.filter(r => { const m = S.byIdAll?.get(r.m); return !m || isMain(m) || (r.d != null && r.d !== 0); });
  // FACEIT only records the per-match change since 2025. For older matches, derive it from the elo
  // before and after the match (only when the jump is a normal single-match size, not an adjustment).
  let prev = null;
  for (const r of S.elo) {
    if (r.e == null) continue;
    if ((r.d == null || r.dv) && prev) { const diff = r.e - prev.e; if (Math.abs(diff) <= 75) { r.d = diff; r.dv = 1; } else if (r.dv) { r.d = null; r.dv = 0; } }
    prev = r;
  }
  S.eloBy = new Map(); for (const r of S.elo) S.eloBy.set(r.m, r);
  for (const e of S.index.values()) {
    e.eloT = eloSum(e.games.filter(g => g.team));
    e.eloV = eloSum(e.games.filter(g => !g.team));
  }
  buildBadges();
}
const findByNick = n => { const l = n.toLowerCase(); for (const e of S.index.values()) for (const k of e.names.keys()) if (k.toLowerCase() === l) return e; return null; };

/* ---------- Player list: scoreboard / groups / avatar grid ---------- */
S.view = store.get('ftf:view') || 'list';      // list | groups | grid
S.side = store.get('ftf:side') || 'team';      // team | vs | all
S.psort = store.get('ftf:psort') || 'games';   // games | wr | recent | elo
S.limit = 60;
S.avCache = new Map(Object.entries(store.get('ftf:av') || {}));
const relTime = t => {
  const d = Math.floor((Date.now() / 1000 - t) / 86400);
  if (d < 1) return 'today'; if (d < 2) return 'yesterday'; if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`; if (d < 365) return `${Math.round(d / 30)} months ago`;
  const y = Math.round(d / 365); return y === 1 ? '1 year ago' : `${y} years ago`;
};
function sideStats(e, side = S.side) {
  if (side === 'team') return { n: e.with, w: e.tw, l: e.tl, elo: e.eloT };
  if (side === 'vs') return { n: e.vs, w: e.vw, l: e.vl, elo: e.eloV };
  return { n: e.games.length, w: e.tw + e.vw, l: e.tl + e.vl, elo: (e.eloT ?? 0) + (e.eloV ?? 0) };
}
let BADGES = new Map();
function buildBadges() {
  BADGES = new Map();
  const short = { best:'Best duo', lucky:'Lucky charm', omen:'Bad omen', ride:'Ride or die', nem:'Nemesis', vic:'Victim', riv:'Rival', old:'Old friend' };
  for (const a of awards()) if (a.e && !BADGES.has(a.e.id)) BADGES.set(a.e.id, [short[a.key], a.hue]);
}
const badge = id => { const b = BADGES.get(id); return b ? `<span class="pbadge" style="--hue:${b[1]}">${b[0]}</span>` : ''; };
function computeRows() {
  const q = $('#q').value, p = parseInput(q);
  if (p && p.kind === 'text') {
    const rows = [];
    for (const e of S.index.values()) { const [sc, name] = score(q, e); if (sc >= .5) rows.push({ e, sc, name }); }
    rows.sort((a, b) => b.sc - a.sc || b.e.games.length - a.e.games.length);
    return { rows, q, head: rows.length ? `${rows.length} similar nickname${rows.length > 1 ? 's' : ''}` : '' };
  }
  let all = [...S.index.values()].filter(e => sideStats(e).n > 0);
  const st = new Map(all.map(e => [e.id, sideStats(e)]));
  const wr = e => { const x = st.get(e.id); return (x.w + x.l) ? x.w / (x.w + x.l) : 0; };
  if (S.psort === 'wr') all = all.filter(e => { const x = st.get(e.id); return x.w + x.l >= 5; });
  const key = { games: e => st.get(e.id).n, wr, recent: e => e.last, elo: e => st.get(e.id).elo ?? -1e9 }[S.psort];
  all.sort((a, b) => key(b) - key(a) || st.get(b.id).n - st.get(a.id).n);
  const who = { team:'teammates', vs:'opponents', all:'players' }[S.side];
  return { rows: all.map(e => ({ e, name: e.nick })), q: '', head: p ? 'Press Enter to open this profile link' :
    `${all.length.toLocaleString()} ${who}${S.psort === 'wr' ? ' with 5+ games' : ''}` };
}
function highlight(name, q) {
  const ql = q.trim().toLowerCase(), i = ql ? name.toLowerCase().indexOf(ql) : -1;
  return i < 0 ? esc(name) : esc(name.slice(0, i)) + '<mark>' + esc(name.slice(i, i + ql.length)) + '</mark>' + esc(name.slice(i + ql.length));
}
function statCell(e) {
  const x = sideStats(e), side = $('#q').value && parseInput($('#q').value)?.kind === 'text' ? 'all' : S.side;
  const y = side === S.side ? x : sideStats(e, side);
  if (side === 'vs') return `<span class="rec ${y.w >= y.l ? 'W' : 'L'}" title="Your record against them">${y.w}–${y.l}</span>`;
  if (S.psort === 'elo' && y.elo != null) return `<span class="${cls(y.elo)}" title="Elo won or lost">${sgn(y.elo)}</span>`;
  const n = y.w + y.l; if (!n) return '<span class="muted">—</span>';
  const r = Math.round(100 * y.w / n);
  return `<span class="${r > 50 ? 'W' : r < 50 ? 'L' : ''}" title="Win rate (${y.w}–${y.l})">${r}%</span>`;
}
function rowHtml({ e, name }, i, q) {
  const n = (q ? sideStats(e, 'all') : sideStats(e)).n;
  const renamed = name !== e.nick ? ` · now ${esc(e.nick)}` : '';
  return `<li class="sb" role="option" id="opt-${i}" data-id="${esc(e.id)}" aria-selected="${S.sel === e.id}">
    <span class="rk" aria-hidden="true">${i + 1}</span>
    <span class="nm"><span class="n">${highlight(name, q)}${badge(e.id)}</span><span class="s">${relTime(e.last)}${renamed}</span></span>
    <span class="g" title="Games">${n}</span><span class="st">${statCell(e)}</span></li>`;
}
function cardHtml({ e, name }, i, q) {
  const n = (q ? sideStats(e, 'all') : sideStats(e)).n, url = S.avCache.get(e.id) || e.avatar;
  return `<li class="gc" role="option" id="opt-${i}" data-id="${esc(e.id)}" aria-selected="${S.sel === e.id}">
    <span class="gav" data-av="${esc(e.id)}" style="background:hsl(${hue(e.nick)} 40% 32%)">${url ? `<img src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : esc((String(e.nick).replace(/[^\p{L}\p{N}]/gu, '') || '?').slice(0, 2).toUpperCase())}</span>
    <span class="gn">${highlight(name, q)}</span>
    <span class="gs">${n} · ${statCell(e)}</span>${BADGES.has(e.id) ? `<span class="gb" style="background:${BADGES.get(e.id)[1]}" title="${esc(BADGES.get(e.id)[0])}"></span>` : ''}</li>`;
}
function renderList() {
  const { rows, q, head } = computeRows();
  const vis = rows.slice(0, S.limit);
  S.rows = vis; S.active = Math.min(S.active, vis.length - 1);
  $('#clr').classList.toggle('hidden', !$('#q').value);
  const colB = S.side === 'vs' && !q ? 'Record' : S.psort === 'elo' && !q ? 'Elo' : 'Win %';
  $('#listHead').innerHTML = `<span>${esc(head)}</span>${S.view !== 'grid' && rows.length ? `<span class="cols" aria-hidden="true"><span>Games</span><span>${colB}</span></span>` : ''}`;
  $$('#viewSeg [data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === S.view));
  $$('#sideSeg [data-side]').forEach(b => b.setAttribute('aria-pressed', b.dataset.side === S.side));
  $('#psort').value = S.psort;
  const list = $('#list');
  list.className = 'list v-' + (S.view === 'grid' ? 'grid' : 'list');
  if (!rows.length) {
    const txt = $('#q').value.trim();
    list.innerHTML = txt
      ? `<li class="empty" role="presentation">No similar nickname in your matches.<br><button class="btn ghost" type="button" id="exactBtn" style="margin-top:12px">Check “${esc(txt)}” on FACEIT</button></li>`
      : `<li class="empty" role="presentation">No players here yet. Try another filter.</li>`;
    $('#exactBtn')?.addEventListener('click', exactLookup);
    $('#q').removeAttribute('aria-activedescendant'); $('#more2').classList.add('hidden');
    return;
  }
  let html;
  if (S.view === 'grid') html = vis.map((r, i) => cardHtml(r, i, q)).join('');
  else if (S.view === 'groups' && !q) {
    const now = Date.now() / 1000, squadMin = S.side === 'vs' ? 3 : 10;
    const groups = [
      [S.side === 'vs' ? 'Your rivals' : 'Your squad', S.side === 'vs' ? `${squadMin}+ games against` : `${squadMin}+ games together`, r => sideStats(r.e).n >= squadMin],
      ['Recent', 'played in the last 30 days', r => now - r.e.last < 30 * 86400],
      ['Everyone else', '', () => true],
    ];
    const used = new Set(); let i = 0; html = '';
    for (const [title, sub, test] of groups) {
      const items = vis.filter(r => !used.has(r.e.id) && test(r)); if (!items.length) continue;
      items.forEach(r => used.add(r.e.id));
      html += `<li class="grp" role="presentation"><b>${title}</b><span>${items.length}${sub ? ' · ' + sub : ''}</span></li>`;
      html += items.map(r => rowHtml(r, i++, q)).join('');
    }
    S.rows = vis.filter(r => used.has(r.e.id));
    // keep keyboard order equal to visual order
    const order = []; for (const [, , test] of groups) for (const r of vis) if (!order.includes(r) && test(r)) order.push(r);
    S.rows = order;
  } else html = vis.map((r, i) => rowHtml(r, i, q)).join('');
  list.innerHTML = html;
  $('#more2').classList.toggle('hidden', rows.length <= S.limit);
  $('#more2').textContent = `Show more (${(rows.length - S.limit).toLocaleString()} left)`;
  setActive(S.active, false);
  if (S.view === 'grid') observeAvatars();
}
function setActive(i, scroll = true) {
  S.active = i;
  $$('#list [role=option]').forEach(o => o.classList.toggle('active', o.id === 'opt-' + i));
  const el = i >= 0 ? $('#opt-' + i) : null;
  if (el) { $('#q').setAttribute('aria-activedescendant', el.id); if (scroll) el.scrollIntoView({ block:'nearest' }); }
  else $('#q').removeAttribute('aria-activedescendant');
}
/* lazy avatars for the grid view */
let avObs, avQueue = [], avBusy = 0;
function observeAvatars() {
  avObs?.disconnect();
  avObs = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { avObs.unobserve(en.target); avQueue.push(en.target.dataset.av); pumpAvatars(); } }), { rootMargin: '200px' });
  $$('#list .gav[data-av]').forEach(el => { if (!el.querySelector('img') && !S.avCache.has(el.dataset.av)) avObs.observe(el); });
}
let avSaveT;
function pumpAvatars() {
  while (avBusy < 3 && avQueue.length) {
    const id = avQueue.shift(); if (S.avCache.has(id)) continue; avBusy++;
    api('players/' + id).then(d => {
      const url = d?.avatar || ''; S.avCache.set(id, url);
      const e = S.index.get(id); if (e && url) e.avatar = url;
      const el = $(`#list .gav[data-av="${CSS.escape(id)}"]`); if (el && url) el.innerHTML = `<img src="${esc(url)}" alt="" referrerpolicy="no-referrer">`;
      clearTimeout(avSaveT); avSaveT = setTimeout(() => { const ent = [...S.avCache.entries()].slice(-2500); store.set('ftf:av', Object.fromEntries(ent)); }, 1000);
    }).catch(() => {}).finally(() => { avBusy--; pumpAvatars(); });
  }
}
let deb;
$('#q').addEventListener('input', () => { $('#notice').innerHTML = ''; S.active = -1; S.limit = 60; clearTimeout(deb); deb = setTimeout(renderList, 110); });
$('#q').addEventListener('keydown', ev => {
  const ids = $$('#list [role=option]').map(o => +o.id.slice(4));
  const pos = ids.indexOf(S.active);
  if (ev.key === 'ArrowDown') { ev.preventDefault(); if (ids.length) setActive(ids[(pos + 1) % ids.length]); }
  else if (ev.key === 'ArrowUp') { ev.preventDefault(); if (ids.length) setActive(ids[pos <= 0 ? ids.length - 1 : pos - 1]); }
  else if (ev.key === 'Enter' && S.active >= 0) { const o = $('#opt-' + S.active); if (o) { ev.preventDefault(); select(o.dataset.id); } }
  else if (ev.key === 'Escape' && $('#q').value) { ev.preventDefault(); clearSearch(); }
});
function clearSearch() { $('#q').value = ''; $('#notice').innerHTML = ''; S.active = -1; renderList(); $('#q').focus(); }
$('#clr').addEventListener('click', clearSearch);
$('#list').addEventListener('click', ev => { const o = ev.target.closest('[role=option]'); if (o) select(o.dataset.id); });
$('#more2').addEventListener('click', () => { S.limit += 60; renderList(); });
$('#viewSeg').addEventListener('click', ev => { const b = ev.target.closest('[data-view]'); if (!b) return; S.view = b.dataset.view; store.set('ftf:view', S.view); S.active = -1; renderList(); });
$('#sideSeg').addEventListener('click', ev => { const b = ev.target.closest('[data-side]'); if (!b) return; S.side = b.dataset.side; store.set('ftf:side', S.side); S.active = -1; S.limit = 60;
  if (parseInput($('#q').value)?.kind === 'text') { $('#q').value = ''; $('#notice').innerHTML = ''; } renderList(); });
$('#psort').addEventListener('change', ev => { S.psort = ev.target.value; store.set('ftf:psort', S.psort); S.active = -1; S.limit = 60; renderList(); });
document.addEventListener('keydown', ev => {
  if (ev.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !$('#app').classList.contains('hidden')) {
    ev.preventDefault(); $('#app').classList.remove('detail-open'); $('#q').focus(); $('#q').select();
  }
});
async function exactLookup() {
  const p = parseInput($('#q').value); if (!p) return;
  $('#notice').innerHTML = `<div class="notice"><span class="spin" aria-hidden="true"></span> Checking FACEIT…</div>`;
  try {
    const pl = await resolvePlayer(p.kind === 'text' ? { kind:'nickname', value:p.value } : p);
    if (!pl) {
      $('#notice').innerHTML = `<div class="notice">No FACEIT account named exactly “${esc(p.value)}”. Exact lookup is case-sensitive, so paste their profile link to be sure.</div>`;
    } else if (S.index.has(pl.player_id)) {
      const e = S.index.get(pl.player_id); e.avatar = pl.avatar || e.avatar; e.prof = pl;
      $('#notice').innerHTML = `<div class="notice ok">Found <b>${esc(pl.nickname)}</b>: you played ${e.games.length} game${e.games.length > 1 ? 's' : ''} together.</div>`;
      select(pl.player_id);
    } else {
      $('#notice').innerHTML = `<div class="notice"><b>${esc(pl.nickname)}</b> exists on FACEIT, but you have <b>never</b> played a ${S.game.toUpperCase()} match with them (${S.matchesAll.length.toLocaleString()} matches checked, tournaments included).</div>`;
    }
  } catch (e) { $('#notice').innerHTML = `<div class="notice">${esc(e.message)}</div>`; }
}
$('#search').addEventListener('submit', ev => { ev.preventDefault(); exactLookup(); });

/* ---------- shared UI pieces ---------- */
function ladder(elo, peakE) {
  // FACEIT level ladder: 10 segments, filled to the current elo, gold tick at the peak.
  const pos = e => { const L = levelOf(e), lo = L === 1 ? 100 : LV[L - 1] + 1, hi = L < 10 ? LV[L] + 1 : 2501;
    return ((L - 1) + Math.max(0, Math.min(1, (e - lo) / (hi - lo)))) * 10; };
  const L = levelOf(elo), p = pos(elo), pk = peakE != null && peakE > elo ? pos(peakE) : null;
  const segs = Array.from({ length: 10 }, (_, i) => { const lv = i + 1, fill = lv < L ? 100 : lv === L ? (p - i * 10) * 10 : 0;
    return `<span class="lseg"><i style="width:${Math.max(0, Math.min(100, fill))}%;background:${lvColor(lv)}"></i></span>`; }).join('');
  return `<div class="ladder" role="img" aria-label="Level ${L} of 10 at ${elo} elo${pk != null ? `, peak ${peakE}` : ''}">
    <div class="lsegs">${segs}</div>
    <span class="mk cur" style="left:${p}%"></span>${pk != null ? `<span class="mk peak" style="left:${pk}%" title="Peak ${peakE}"></span>` : ''}
    <div class="lnums" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<span style="color:${i + 1 === L ? lvColor(L) : ''}">${i + 1}</span>`).join('')}</div></div>`;
}
const secnav = items => `<nav class="secnav" aria-label="Jump to section">${items.map(([id, l]) => `<a href="#${id}" data-jump="${id}">${l}</a>`).join('')}</nav>`;
let spyObs;
function spy() {
  spyObs?.disconnect();
  const links = $$('.secnav [data-jump]'); if (!links.length) return;
  const mark = id => links.forEach(a => { const on = a.dataset.jump === id; a.toggleAttribute('aria-current', on);
    if (on) { const nav = a.parentElement; nav.scrollTo({ left: a.offsetLeft - nav.clientWidth / 2 + a.clientWidth / 2, behavior: 'smooth' }); } });
  spyObs = new IntersectionObserver(es => { const vis = es.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]; if (vis) mark(vis.target.id); },
    { rootMargin: '-130px 0px -60% 0px' });
  $$('#detail [data-secid]').forEach(el => spyObs.observe(el));
  if (scrollY < 200) mark(links[0].dataset.jump);
}
function setNav(which) {
  $$('.bnav [data-nav]').forEach(b => b.toggleAttribute('aria-current', b.dataset.nav === which));
  $('#hdDash').setAttribute('aria-current', String(which === 'dash'));
}

/* =========================================================
   DASHBOARD
   ========================================================= */
function streaks(asc) {
  let cur = 0, curW = null, bestW = 0, bestL = 0, run = 0, runW = null;
  for (const x of asc) { if (x.w === runW) run++; else { run = 1; runW = x.w; } if (runW) bestW = Math.max(bestW, run); else bestL = Math.max(bestL, run); }
  cur = run; curW = runW;
  return { cur, curW, bestW, bestL };
}
function sessions(asc) {
  const byIdx = [[], [], [], [], []], afterW = [], afterL = [];
  let prev = null, idx = 0;
  for (const x of asc) {
    const same = prev && x.t - prev.t < 2 * 3600;
    idx = same ? idx + 1 : 1;
    byIdx[Math.min(idx, 5) - 1].push(x.w);
    if (same) (prev.w ? afterW : afterL).push(x.w);
    prev = x;
  }
  const wr = a => a.length ? 100 * a.reduce((s, v) => s + v, 0) / a.length : null;
  return { idx: byIdx.map(a => ({ n: a.length, wr: wr(a) })), afterW: { n: afterW.length, wr: wr(afterW) }, afterL: { n: afterL.length, wr: wr(afterL) } };
}
function heat(asc) {
  const g = Array.from({ length: 7 }, () => Array.from({ length: 6 }, () => ({ n: 0, w: 0 })));
  for (const x of asc) { const d = new Date(x.t * 1000), c = g[(d.getDay() + 6) % 7][Math.floor(d.getHours() / 4)]; c.n++; c.w += x.w; }
  return g;
}
function mapStats(rs) {
  const by = new Map();
  for (const x of rs) { if (!x.map) continue; const a = by.get(x.map) || []; a.push(x); by.set(x.map, a); }
  return [...by.entries()].map(([map, a]) => ({ map, ...agg(a) }));
}
function awards() {
  const all = [...S.index.values()];
  const pick = (arr, fn) => arr.reduce((b, e) => (b == null || fn(e) > fn(b) ? e : b), null);
  const out = [];
  const tm5 = all.filter(e => e.tw + e.tl >= 5);
  const best = pick(tm5, e => e.tw / (e.tw + e.tl) + e.with / 1e4);
  out.push({ key:'best', t:'Best teammate', hue:'#ffc83d', ic:'star', e:best, d: best && `${Math.round(100 * best.tw / (best.tw + best.tl))}% win rate · ${best.tw}–${best.tl}`, none:'Play 5+ games with someone' });
  const lucky = pick(all.filter(e => e.eloT > 0), e => e.eloT);
  out.push({ key:'lucky', t:'Lucky charm', hue:'#3dd47f', ic:'up', e:lucky, d: lucky && `${sgn(lucky.eloT)} elo won together`, none:'Needs elo data' });
  const omen = pick(all.filter(e => e.eloT < 0), e => -e.eloT);
  out.push({ key:'omen', t:'Bad omen', hue:'#ff5c6c', ic:'down', e:omen, d: omen && `${sgn(omen.eloT)} elo lost together`, none:'Nobody costs you elo' });
  const ride = pick(all.filter(e => e.with > 0), e => e.with + e.tw / 1e3);
  out.push({ key:'ride', t:'Ride or die', hue:'#ff7a33', ic:'people', e:ride, d: ride && `${ride.with} games as teammates`, none:'No teammates yet' });
  const nem = pick(all.filter(e => e.vl >= 2), e => e.vl - e.vw / 10);
  out.push({ key:'nem', t:'Nemesis', hue:'#c77dff', ic:'skull', e:nem, d: nem && `beat you ${nem.vl}× · you ${nem.vw}–${nem.vl}`, none:'No nemesis (yet)' });
  const vic = pick(all.filter(e => e.vw >= 2), e => e.vw - e.vl / 10);
  out.push({ key:'vic', t:'Favourite victim', hue:'#8fa3ff', ic:'target', e:vic, d: vic && `you beat them ${vic.vw}× · ${vic.vw}–${vic.vl}`, none:'Beat someone twice' });
  const riv = pick(all.filter(e => e.vs >= 2), e => e.vs);
  out.push({ key:'riv', t:'Arch-rival', hue:'#ff9f1c', ic:'swords', e:riv, d: riv && `${riv.vs} games on the other side`, none:'No repeat opponents' });
  const old = pick(all.filter(e => e.with >= 3 && Date.now() / 1000 - e.last < 60 * 86400), e => e.last - e.first);
  out.push({ key:'old', t:'Longest friendship', hue:'#4cc9f0', ic:'clock', e:old, d: old && `since ${fmtDate(old.first)}`, none:'Keep queueing together' });
  return out;
}
function eloRangeStart() {
  const now = Date.now() / 1000, r = S.eloRange;
  return r === '1m' ? now - 30 * 86400 : r === '3m' ? now - 91 * 86400 : r === '1y' ? now - 365 * 86400 : 0;
}
function renderDash() {
  S.sel = null; ++S.token;
  $$('#list [role=option]').forEach(o => o.setAttribute('aria-selected', 'false'));
    updateUrl(null);
  const me = S.me, prof = me.prof || {}, g = prof.games?.[S.game] || {};
  const elo = g.faceit_elo ?? S.elo.at(-1)?.e, lvl = g.skill_level || (elo ? levelOf(elo) : null);
  const asc = S.elo, withElo = asc.filter(x => x.e != null);
  const peak = withElo.reduce((b, x) => (!b || x.e > b.e ? x : b), null);
  const low = withElo.reduce((b, x) => (!b || x.e < b.e ? x : b), null);
  const month = asc.filter(x => x.t > Date.now() / 1000 - 30 * 86400), monthElo = month.length ? eloDiff(month) : 0;
  const peakE = peak ? Math.max(peak.e, elo ?? -Infinity) : null;          // live elo can be newer than the history
  const gap = peakE != null && elo != null ? elo - peakE : null;           // 0 = at peak, negative = below
  const atPeak = gap === 0;
  const gapHtml = gap == null ? '' : atPeak
    ? '<span class="verdict" style="color:var(--gold)">At peak elo</span>'
    : `<span class="verdict" style="color:var(--loss)">${sgn(gap)} from peak</span>`;
  const st = streaks(asc), all = agg(asc), last20 = agg(asc.slice(-20));
  const life = S.life?.lifetime || {};
  const hasElo = asc.length > 0;
  // ---- hero: elo, level ladder, key numbers ----
  let hero = '';
  if (elo != null) {
    const L = levelOf(elo), lo = L === 1 ? 100 : LV[L - 1] + 1, hi = L < 10 ? LV[L] + 1 : null;
    const strip = (items, c = '') => `<dl class="strip ${c}">${items.filter(Boolean).map(([t, v, n]) => `<div><dt>${t}</dt><dd>${v}</dd>${n ? `<span>${n}</span>` : ''}</div>`).join('')}</dl>`;
    const curStr = st.curW == null ? '—' : `<span class="${st.curW ? 'W' : 'L'}">${st.cur}${st.curW ? 'W' : 'L'}</span>`;
    hero = `<section class="hero2" id="d-overview" data-secid>
      <div class="eloblock">
        ${lvBadge(lvl || L, 'lg')}
        <div class="elo-main"><div class="elo-n">${elo}</div><div class="elo-l">elo, level ${lvl || L}</div></div>
        ${gap == null ? '' : atPeak
          ? `<div class="gapbox at"><b>At peak elo</b><span>your highest ever</span></div>`
          : `<div class="gapbox"><b>${sgn(gap)}</b><span>from your peak of ${peakE}</span></div>`}
      </div>
      ${ladder(elo, peakE)}
      <div class="ladder-foot"><span>${hi ? `<b>${hi - elo}</b> to level ${L + 1}` : 'Top level'}</span><span>${L > 1 ? `${elo - lo + 1} above level ${L - 1}` : ''}</span></div>
      ${strip([
        ['Peak', peakE != null ? `<span class="G">${peakE}</span>` : '—', peak ? (atPeak && elo > peak.e ? 'today' : fmtDate(peak.t)) : ''],
        ['Lowest', low ? low.e : '—', low ? fmtDate(low.t) : ''],
        ['Last 30 days', monthElo != null ? `<span class="${cls(monthElo)}">${sgn(monthElo)}</span>` : '—', `${month.length} games`],
        ['Streak', curStr, `best ${st.bestW}W, worst ${st.bestL}L`],
      ])}
      ${strip([
        ['Matches', matchCount().main.toLocaleString(), `${matchCount().queue.toLocaleString()} matchmaking, ${matchCount().hub.toLocaleString()} club`],
        ['Win rate', pct(all?.wr), ''],
        ['K/D', f2(all?.kd), ''],
        ['ADR', f1(all?.adr), ''],
        ['Headshots', pct(all?.hsp), ''],
        ['K/R', f2(all?.kr), ''],
      ], 'perf')}
    </section>`;
  }
  const kpis = '';
  // elo chart
  const eloBox = `<section class="sec box" id="d-elo" data-secid><div class="boxhead"><h3>Elo history</h3><div class="seg rangeseg" role="group" aria-label="Elo chart range">${[['1m', '1M'], ['3m', '3M'], ['1y', '1Y'], ['all', 'All']].map(([v, l]) => `<button type="button" data-range="${v}" aria-pressed="${S.eloRange === v}">${l}</button>`).join('')}</div></div>
    <p class="sub" id="eloSub" aria-live="polite"></p><div class="fig tall" id="eloChart" role="img"></div>
    <div class="legend" aria-hidden="true"><span><i style="background:#ff5500"></i>Elo after each match</span><span><i style="background:#ffc83d"></i>Peak</span><span><i style="background:#3a3a44"></i>Level borders</span></div></section>`;
  // form
  const last = asc.slice(-20);
  const formStrip = `<div class="form20" aria-label="Last ${last.length} results, oldest first">${last.map(x => `<a class="${x.w ? 'w' : 'l'}" href="${esc(roomUrl(x.m))}" target="_blank" rel="noopener" title="${esc(`${fmtDate(x.t)} · ${x.map} · ${x.k}-${x.dd} · ${sgn(x.d)} elo`)}" aria-label="${x.w ? 'Win' : 'Loss'} on ${esc(x.map)}, ${fmtDate(x.t)}">${x.w ? 'W' : 'L'}</a>`).join('')}</div>`;
  const row = (label, a, b, fmt, hiBetter = true) => {
    const better = a != null && b != null && fmt(a) !== fmt(b) ? ((a > b) === hiBetter ? 'a' : 'b') : '';
    return `<tr><td>${label}</td><td class="${better === 'a' ? 'better' : ''}">${fmt(a)}</td><td class="${better === 'b' ? 'better' : ''}">${fmt(b)}</td></tr>`;
  };
  let formVerdict = '';
  if (last20 && all && asc.length >= 30) {
    const d = last20.kd - all.kd;
    formVerdict = `<p class="tip">${d > .08 ? `<b>In form.</b> Your K/D over the last 20 is ${f2(last20.kd)}, above your usual ${f2(all.kd)}. Keep queueing.` :
      d < -.08 ? `<b>Slump alert.</b> Your K/D over the last 20 is ${f2(last20.kd)}, below your usual ${f2(all.kd)}. Maybe a warm-up deathmatch first.` :
      `<b>Steady.</b> You're playing at your usual level (K/D ${f2(last20.kd)}).`}</p>`;
  }
  const formBox = `<div class="box"><h3>Recent form</h3><p class="sub">Last ${last.length} matches · click one to open the room</p>${formStrip}
    ${last20 ? `<table class="cmp"><thead><tr><th>Metric</th><th>Last 20</th><th>All time</th></tr></thead><tbody>
      ${row('Win rate', last20.wr, all.wr, pct)}${row('K/D', last20.kd, all.kd, f2)}${row('ADR', last20.adr, all.adr, f1)}${row('Headshot %', last20.hsp, all.hsp, pct)}${row('K/R', last20.kr, all.kr, f2)}
      <tr><td>Elo change</td><td class="${cls(eloDiff(asc.slice(-20)))}">${sgn(eloDiff(asc.slice(-20)))}</td><td class="${cls(eloDiff(asc))}">${sgn(eloDiff(asc))}</td></tr></tbody></table>` : ''}${formVerdict}</div>`;
  // playstyle
  const m = (label, val, max, fmt, note) => val == null || isNaN(val) ? '' : `<div class="meter"><div class="row"><span>${label}</span><b>${fmt(val)}</b></div><div class="bar" aria-hidden="true"><span style="width:${Math.min(100, 100 * val / max)}%"></span></div>${note ? `<div class="hint">${note}</div>` : ''}</div>`;
  const lf = k => life[k] != null && life[k] !== '' ? +life[k] : null;
  const lp = k => lf(k) == null ? null : lf(k) * 100;
  const style = `<div class="box"><h3>Playstyle</h3><p class="sub">FACEIT lifetime stats</p><div class="meters">
    ${m('Entry success', lp('Entry Success Rate'), 100, pct, lf('Total Entry Count') ? `${lf('Total Entry Wins')} won of ${lf('Total Entry Count')} opening duels` : '')}
    ${m('1v1 clutches won', lp('1v1 Win Rate'), 100, pct, lf('Total 1v1 Count') ? `${lf('Total 1v1 Wins')} of ${lf('Total 1v1 Count')}` : '')}
    ${m('1v2 clutches won', lp('1v2 Win Rate'), 100, pct)}
    ${m('Flash success', lp('Flash Success Rate'), 100, pct, lf('Enemies Flashed per Round') ? `${f2(lf('Enemies Flashed per Round'))} enemies flashed per round` : '')}
    ${m('Utility damage / round', lf('Utility Damage per Round'), 15, f1)}
    ${m('Sniper kill rate', lp('Sniper Kill Rate'), 50, pct)}
  </div>${life['Entry Success Rate'] == null ? '<p class="hint">Not available for this account.</p>' : ''}</div>`;
  // maps
  const ms = mapStats(asc).filter(x => x.n >= 1);
  const enough = ms.filter(x => x.n >= 5);
  const bestMap = enough.reduce((b, x) => (!b || x.wr > b.wr ? x : b), null), worstMap = enough.reduce((b, x) => (!b || x.wr < b.wr ? x : b), null);
  const k = S.mapSort.key, dir = S.mapSort.dir;
  ms.sort((a, b) => ((a[k] ?? -1e9) > (b[k] ?? -1e9) ? 1 : (a[k] ?? -1e9) < (b[k] ?? -1e9) ? -1 : 0) * dir || b.n - a.n);
  const mth = (key, label, c = 'num') => { const on = k === key; return `<th class="${c}" ${on ? `aria-sort="${dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-msort="${key}">${label}<span aria-hidden="true">${on ? (dir > 0 ? ' ▲' : ' ▼') : ''}</span></button></th>`; };
  const mapsBox = `<section class="sec" id="d-maps" data-secid><h3>Map pool</h3><p class="lead">${bestMap && worstMap && bestMap !== worstMap ? `Pick <b class="W">${esc(bestMap.map)}</b> (${pct(bestMap.wr)}, ${sgn(bestMap.elo)} elo). Ban <b class="L">${esc(worstMap.map)}</b> (${pct(worstMap.wr)}, ${sgn(worstMap.elo)} elo).` : 'Your results on every map.'}</p>
    <div class="scroll"><table class="tbl"><thead><tr>${mth('map', 'Map', '')}${mth('n', 'Games')}${mth('wr', 'Win rate')}${mth('kd', 'K/D')}${mth('adr', 'ADR', 'num c-adr')}${mth('elo', 'Elo ±')}</tr></thead><tbody>
    ${ms.map(x => `<tr><td>${esc(x.map)}${x === bestMap ? '<span class="pill best">best</span>' : ''}${x === worstMap && x !== bestMap ? '<span class="pill worst">worst</span>' : ''}</td><td class="num">${x.n}</td>
      <td class="num"><span class="wrbar" aria-hidden="true"><i style="width:${x.wr}%"></i></span>${pct(x.wr)}</td><td class="num">${f2(x.kd)}</td><td class="num c-adr">${f1(x.adr)}</td><td class="num ${cls(x.elo)}">${sgn(x.elo)}</td></tr>`).join('')}
    </tbody></table></div></section>`;
  // habits
  const H = heat(asc), days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], blocks = ['0–4', '4–8', '8–12', '12–16', '16–20', '20–24'];
  let bestSlot = null;
  H.forEach((r, d) => r.forEach((c, b) => { if (c.n >= 5 && (!bestSlot || c.w / c.n > bestSlot.wr)) bestSlot = { d, b, wr: c.w / c.n, n: c.n }; }));
  const heatHtml = `<div class="heat" role="table" aria-label="Win rate by day and time">
    <span></span>${blocks.map(b => `<span class="h">${b}</span>`).join('')}
    ${H.map((r, d) => `<span class="r">${days[d]}</span>` + r.map((c, b) => { const wr = c.n ? c.w / c.n : null;
      const bg = c.n ? `hsl(${Math.round(Math.max(0, Math.min(1, (wr - .3) / .4)) * 135)} 70% 42% / ${Math.min(1, .3 + c.n / 10)})` : 'var(--panel3)';
      const lab = `${days[d]} ${blocks[b]}h: ${c.n ? `${c.n} games, ${Math.round(100 * wr)}% win rate` : 'no games'}`;
      return `<button type="button" class="c" style="background:${bg}" title="${lab}" aria-label="${lab}" data-heat="${esc(lab)}"></button>`; }).join('')).join('')}
  </div>`;
  const ss = sessions(asc);
  const maxN = Math.max(1, ...ss.idx.map(x => x.n));
  const sessHtml = `<div class="maps">${ss.idx.map((x, i) => `<div class="maprow" style="cursor:default"><span>Game ${i + 1}${i === 4 ? '+' : ''}</span><span class="mb" aria-hidden="true"><i style="width:${x.wr ?? 0}%"></i></span><span>${x.n ? pct(x.wr) : '—'}</span></div>`).join('')}</div>`;
  let fatigue = '';
  const s1 = ss.idx[0], drop = ss.idx.slice(1).findIndex(x => x.n >= 5 && x.wr != null && s1.wr != null && x.wr < s1.wr - 10);
  const later = ss.idx.slice(1).some(x => x.n >= 5);
  if (s1.n >= 5 && !later) fatigue = 'You mostly play one game per session, so there is no fatigue to measure yet.';
  else if (s1.n >= 5) fatigue = drop >= 0 ? `Your win rate drops in game ${drop + 2} of a session (${pct(ss.idx[drop + 1].wr)} vs ${pct(s1.wr)} in game 1). Consider stopping after ${drop + 1}.` : 'No real fatigue: you play as well late in a session as early.';
  const tilt = ss.afterW.n >= 5 && ss.afterL.n >= 5 ? ss.afterL.wr - ss.afterW.wr : null;
  const pre = asc.filter(x => x.pre), solo = asc.filter(x => !x.pre), ap = agg(pre), as = agg(solo);
  const habits = `<section class="sec" id="d-habits" data-secid><h3>Habits</h3><p class="lead">When and how you win. Based on ${asc.length} matches.</p><div class="grid2 even">
    <div class="box"><h3>Prime time</h3><p class="sub" id="heatSub">${bestSlot ? `Best: ${days[bestSlot.d]} ${blocks[bestSlot.b]}h · ${Math.round(100 * bestSlot.wr)}% over ${bestSlot.n} games` : 'Green is a higher win rate; stronger colour means more games'}</p>${heatHtml}</div>
    <div class="box"><h3>Session fatigue</h3><p class="sub">Win rate by game number in a session (gap under 2h)</p>${sessHtml}
      ${fatigue ? `<p class="tip">${fatigue}</p>` : ''}</div>
    <div class="box"><h3>Tilt meter</h3><p class="sub">Win rate in the game right after…</p>
      <div class="maps"><div class="maprow" style="cursor:default"><span>a win</span><span class="mb" aria-hidden="true"><i style="width:${ss.afterW.wr ?? 0}%"></i></span><span>${pct(ss.afterW.wr)}</span></div>
      <div class="maprow" style="cursor:default"><span>a loss</span><span class="mb" aria-hidden="true"><i style="width:${ss.afterL.wr ?? 0}%"></i></span><span>${pct(ss.afterL.wr)}</span></div></div>
      ${tilt != null ? `<p class="tip">${tilt < -8 ? `<b>You tilt.</b> After a loss you win ${pct(ss.afterL.wr)}, ${Math.round(-tilt)} points less than after a win. Take a break after a loss.` : tilt > 8 ? `<b>Bounce-back king.</b> You win more after a loss (${pct(ss.afterL.wr)}) than after a win.` : `<b>Ice cold.</b> A loss doesn't change how you play next game.`}</p>` : ''}</div>
    <div class="box"><h3>Solo vs party</h3><p class="sub">Queued alone vs with a premade</p>
      <table class="cmp"><thead><tr><th></th><th>Solo</th><th>Party</th></tr></thead><tbody>
      <tr><td>Games</td><td>${as?.n ?? 0}</td><td>${ap?.n ?? 0}</td></tr>
      ${row('Win rate', as?.wr, ap?.wr, pct)}${row('K/D', as?.kd, ap?.kd, f2)}
      <tr><td>Elo ±</td><td class="${cls(as?.elo)}">${sgn(as?.elo)}</td><td class="${cls(ap?.elo)}">${sgn(ap?.elo)}</td></tr></tbody></table>
      ${as && ap && as.n >= 10 && ap.n >= 10 ? `<p class="tip">${ap.wr > as.wr + 5 ? `Queue with friends: party win rate is ${Math.round(ap.wr - as.wr)} points higher.` : as.wr > ap.wr + 5 ? `You do better solo (${Math.round(as.wr - ap.wr)} points higher win rate).` : 'Solo or party, it makes little difference for you.'}</p>` : ''}</div>
  </div></section>`;
  // awards
  const aw = awards();
  const awardsHtml = `<section class="sec" id="d-people" data-secid><h3>Hall of fame</h3><p class="lead">Your people, ranked. Click a card to open the player.</p><div class="awards">
    ${aw.map(a => `<button type="button" class="award" style="--hue:${a.hue}" ${a.e ? `data-goto="${esc(a.e.id)}"` : 'disabled'}>${icon(a.ic, 'ic')}<span class="t">${a.t}</span><span class="n">${a.e ? esc(a.e.nick) : '—'}</span><span class="d">${a.e ? a.d : a.none}</span></button>`).join('')}
  </div></section>`;
  // records
  const maxBy = (fn, filt = () => true) => asc.filter(filt).reduce((b, x) => (fn(x) != null && (!b || fn(x) > fn(b)) ? x : b), null);
  const recK = maxBy(x => x.k), recA = maxBy(x => x.adr), recKd = maxBy(x => x.kd, x => x.r >= 13), recUp = maxBy(x => x.d), recDn = maxBy(x => x.d == null ? null : -x.d);
  const sum = f => asc.reduce((s, x) => s + (f(x) || 0), 0);
  const rc = (x, v, k) => x ? `<a class="rec" href="${esc(roomUrl(x.m))}" target="_blank" rel="noopener"><div class="v">${v}</div><div class="k">${k}</div><div class="d">${esc(x.map)} · ${fmtDate(x.t)}</div></a>` : '';
  const rs = (v, k, d) => `<div class="rec"><div class="v">${v}</div><div class="k">${k}</div><div class="d">${d}</div></div>`;
  const recs = `<section class="sec" id="d-records" data-secid><h3>Personal records</h3><p class="lead">Click a record to open that match.</p><div class="recs">
    ${rc(recK, recK?.k, 'most kills')}${rc(recA, f1(recA?.adr), 'best ADR')}${rc(recKd, f2(recKd?.kd), 'best K/D')}
    ${rc(recUp, `<span class="up">${sgn(recUp?.d)}</span>`, 'biggest elo gain')}${rc(recDn, `<span class="down">${sgn(recDn?.d)}</span>`, 'biggest elo loss')}
    ${rs(sum(x => x.k5), 'aces', `${sum(x => x.k4)} quad kills`)}${rs(sum(x => x.k3), 'triple kills', 'all time')}${rs(sum(x => x.mvp).toLocaleString(), 'MVP rounds', 'all time')}
    ${rs(st.bestW, 'longest win streak', `worst losing run: ${st.bestL}`)}
  </div></section>`;
  const head = `<div class="dhead">
      ${avatar(me.nick, me.av, 'lg')}
      <div class="who"><h2>${esc(me.nick)}</h2><div class="meta">${g.region ? esc(g.region) + ', ' : ''}${S.game.toUpperCase()}, ${countLine()}</div></div>
      <div class="links"><a class="btn ghost" href="https://www.faceit.com/en/players/${encodeURIComponent(me.nick)}" target="_blank" rel="noopener" aria-label="FACEIT profile, opens in new tab">${icon('ext')}<span class="bl">FACEIT profile</span></a>
      <button class="btn ghost" type="button" id="share" aria-label="Copy link">${icon('link')}<span class="bl">Copy link</span></button></div></div>`;
  const noElo = !hasElo ? `<p class="notice" style="margin-top:16px">Elo history is temporarily unavailable. Retrying automatically, so elo stats will appear here on their own.</p>` : '';
  const nav = hasElo ? secnav([['d-overview', 'Overview'], ['d-elo', 'Elo'], ['d-form', 'Form'], ['d-people', 'People'], ['d-maps', 'Maps'], ['d-habits', 'Habits'], ['d-records', 'Records']]) : '';
  $('#detail').innerHTML = head + nav + noElo + (hasElo ? hero + eloBox + `<section class="sec grid2" id="d-form" data-secid>${formBox}${style}</section>` + awardsHtml + mapsBox + habits + recs : awardsHtml + `<div class="sec">${style}</div>`);
  spy();
  setNav('dash');
  $('#app').classList.add('detail-open');
  drawElo();
}
function drawElo() {
  const fig = $('#eloChart'); if (!fig || !fig.clientWidth) return;
  const from = eloRangeStart(), pts = S.elo.filter(x => x.e != null && x.t >= from);
  const sub = $('#eloSub');
  if (pts.length < 2) { fig.innerHTML = '<p class="hint" style="padding:20px 0">Not enough matches in this range.</p>'; sub.textContent = ''; return; }
  const W = fig.clientWidth, H = fig.clientHeight, pl = 40, pr = 10, pt = 10, pb = 22;
  let lo = Math.min(...pts.map(p => p.e)), hi = Math.max(...pts.map(p => p.e));
  const padY = Math.max(25, (hi - lo) * .08); lo -= padY; hi += padY;
  const X = i => pl + (W - pl - pr) * i / (pts.length - 1), Y = e => pt + (H - pt - pb) * (1 - (e - lo) / (hi - lo));
  let s = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="ea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5500" stop-opacity=".35"/><stop offset="1" stop-color="#ff5500" stop-opacity="0"/></linearGradient></defs>`;
  LV.slice(1).forEach((v, i) => { if (v > lo && v < hi) { const y = Y(v + .5); s += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" stroke="#3a3a44" stroke-dasharray="4 4"/><text x="${W - pr}" y="${y - 4}" fill="${lvColor(i + 2)}" font-size="11" text-anchor="end" opacity=".8">Lv ${i + 2}</text>`; } });
  const ticks = [lo + padY, (lo + hi) / 2, hi - padY].map(Math.round);
  ticks.forEach(t => { s += `<text x="${pl - 6}" y="${Y(t) + 4}" fill="#a3a3b2" font-size="11" text-anchor="end">${t}</text>`; });
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.e).toFixed(1)}`).join('');
  s += `<path d="${d}L${X(pts.length - 1)},${H - pb}L${pl},${H - pb}Z" fill="url(#ea)"/><path d="${d}" fill="none" stroke="#ff5500" stroke-width="2" stroke-linejoin="round"/>`;
  const pk = pts.reduce((b, p, i) => (p.e > pts[b].e ? i : b), 0);
  s += `<circle cx="${X(pk)}" cy="${Y(pts[pk].e)}" r="5" fill="#ffc83d" stroke="#1b1b20" stroke-width="2"/>`;
  s += `<text x="${Math.min(Math.max(X(pk), pl + 30), W - 40)}" y="${Math.max(Y(pts[pk].e) - 10, 12)}" fill="#ffc83d" font-size="12" font-weight="700" text-anchor="middle">${pts[pk].e}</text>`;
  s += `<text x="${pl}" y="${H - 5}" fill="#a3a3b2" font-size="11">${esc(fmtDate(pts[0].t))}</text><text x="${W - pr}" y="${H - 5}" fill="#a3a3b2" font-size="11" text-anchor="end">${esc(fmtDate(pts.at(-1).t))}</text>`;
  s += `<line id="ecx" x1="0" x2="0" y1="${pt}" y2="${H - pb}" stroke="#eeeef2" stroke-opacity=".35" visibility="hidden"/><circle id="ecd" r="4.5" fill="#eeeef2" visibility="hidden"/>`;
  s += `<rect x="${pl}" y="0" width="${W - pl - pr}" height="${H}" fill="transparent" id="eov"/></svg>`;
  fig.innerHTML = s;
  const first = pts[0].e, lastE = pts.at(-1).e;
  const def = `${pts.length} matches · ${sgn(lastE - first)} elo in this range · peak ${pts[pk].e} (${fmtDate(pts[pk].t)})`;
  sub.textContent = def;
  fig.setAttribute('aria-label', `Elo chart: from ${first} to ${lastE} over ${pts.length} matches, peak ${pts[pk].e}`);
  const cx = fig.querySelector('#ecx'), cd = fig.querySelector('#ecd');
  const move = ev => {
    const r = fig.getBoundingClientRect(), x = ev.clientX - r.left;
    const i = Math.max(0, Math.min(pts.length - 1, Math.round((x - pl) / (W - pl - pr) * (pts.length - 1)))), p = pts[i];
    cx.setAttribute('x1', X(i)); cx.setAttribute('x2', X(i)); cx.setAttribute('visibility', 'visible');
    cd.setAttribute('cx', X(i)); cd.setAttribute('cy', Y(p.e)); cd.setAttribute('visibility', 'visible');
    sub.innerHTML = `<b>${p.e}</b> elo <span class="${cls(p.d)}">(${sgn(p.d)})</span> · ${esc(fmtDate(p.t))} · ${esc(p.map)} · ${p.k}-${p.dd} · <span class="${p.w ? 'W' : 'L'}">${p.w ? 'Win' : 'Loss'}</span>`;
  };
  fig.onpointermove = move; fig.onpointerdown = move;
  fig.onpointerleave = () => { cx.setAttribute('visibility', 'hidden'); cd.setAttribute('visibility', 'hidden'); sub.textContent = def; };
}

/* =========================================================
   PLAYER PAGE
   ========================================================= */
function parseStats(d) {
  if (!d?.rounds?.length) return null;
  const k = {}, sc = {}, map = [], parts = [];
  for (const r of d.rounds) {
    map.push((r.round_stats?.Map || '?').replace(/^de_/, ''));
    parts.push(r.round_stats?.Score || '');
    for (const t of r.teams || []) {
      sc[t.team_id] = t.team_stats?.['Final Score'];
      for (const p of t.players || []) {
        const s = p.player_stats || {}, o = k[p.player_id] || [0, 0];
        o[0] += +s.Kills || 0; o[1] += +s.Deaths || 0; k[p.player_id] = o;
      }
    }
  }
  return { map, sc, raw: parts.join(' | '), n: d.rounds.length, k };
}
let saveT;
function saveStats() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    let entries = [...S.stats.entries()].filter(([, v]) => v);
    if (entries.length > 3000) entries = entries.slice(-3000);
    store.set('ftf:stats', Object.fromEntries(entries));
  }, 800);
}
const mapOf = id => S.stats.get(id)?.map || (S.eloBy.get(id)?.map ? [S.eloBy.get(id).map] : null);
const kdOf = (st, id, isMe, mid) => { if (st?.k?.[id]) return `${st.k[id][0]}-${st.k[id][1]}`; if (isMe) { const r = S.eloBy.get(mid); if (r) return `${r.k}-${r.dd}`; } return ''; };
const kdNum = (st, id, isMe, mid) => { if (st?.k?.[id]) return st.k[id][0] / Math.max(1, st.k[id][1]); if (isMe) { const r = S.eloBy.get(mid); if (r) return r.k / Math.max(1, r.dd); } return -1; };
let raf = 0;
async function loadStats(e, token) {
  const queue = e.games.slice(0, S.statLimit).filter(g => !S.stats.has(g.m.id));
  let i = 0;
  const worker = async () => {
    while (i < queue.length && token === S.token) {
      const g = queue[i++];
      try { S.stats.set(g.m.id, parseStats(await api(`matches/${g.m.id}/stats`))); } catch { S.stats.set(g.m.id, null); }
      saveStats();
      if (token === S.token && !raf) raf = requestAnimationFrame(() => { raf = 0; if (S.sel === e.id) renderDetail(e, true); });
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}
async function select(id) {
  const e = S.index.get(id); if (!e) return;
  if (S.sel !== id) { S.f = { side:'all', res:'all', map:'all' }; S.sort = { key:'date', dir:-1 }; S.open.clear(); S.statLimit = 120; }
  S.sel = id; const token = ++S.token;
  $$('#list [role=option]').forEach(o => o.setAttribute('aria-selected', o.dataset.id === id));
  $('#app').classList.add('detail-open');
  renderDetail(e);
  updateUrl(e);
  announce(`${e.nick}: ${e.games.length} games together`);
  if (matchMedia('(max-width:900px)').matches) { scrollTo({ top:0 }); $('#detail').focus({ preventScroll:true }); }
  const rerender = () => { if (S.sel === id) renderDetail(e, true); };
  if (!e.prof) api('players/' + id).then(d => { if (!d) return; e.prof = d; e.avatar = d.avatar || e.avatar; rerender();
    if (e.avatar) { S.avCache.set(id, e.avatar); const g = $(`#list .gav[data-av="${CSS.escape(id)}"]`); if (g) g.innerHTML = `<img src="${esc(e.avatar)}" alt="" referrerpolicy="no-referrer">`; } }).catch(() => {});
  if (!e.life) api(`players/${id}/stats/${S.game}`).then(d => { e.life = d?.lifetime || {}; rerender(); }).catch(() => { e.life = {}; });
  loadStats(e, token);
}
function updateUrl(e) {
  try { const u = new URL(location.href); u.search = ''; u.searchParams.set('me', S.me.nick); if (e) u.searchParams.set('with', e.nick); if (S.game !== 'cs2') u.searchParams.set('game', S.game); history.replaceState(null, '', u); } catch {}
}
function filtered(e) {
  let gs = e.games.filter(g => S.f.side === 'all' || (S.f.side === 'team') === g.team);
  if (S.f.res !== 'all') gs = gs.filter(g => won(g.m) === (S.f.res === 'win'));
  if (S.f.map !== 'all') gs = gs.filter(g => mapOf(g.m.id)?.includes(S.f.map));
  const d = S.sort.dir, key = S.sort.key;
  const val = g => { const st = S.stats.get(g.m.id);
    return key === 'date' ? g.m.t : key === 'you' ? kdNum(st, S.me.id, true, g.m.id) : key === 'them' ? kdNum(st, e.id) : key === 'elo' ? (S.eloBy.get(g.m.id)?.d ?? -1e9) : (mapOf(g.m.id)?.[0] || '~'); };
  return gs.sort((a, b) => { const x = val(a), y = val(b); return (x > y ? 1 : x < y ? -1 : 0) * d || b.m.t - a.m.t; });
}
function activity(e) {
  const by = new Map();
  for (const g of e.games) { const d = new Date(g.m.t * 1000), k = d.getFullYear() * 12 + d.getMonth(); const o = by.get(k) || { t:0, v:0 }; g.team ? o.t++ : o.v++; by.set(k, o); }
  const keys = [...by.keys()], hi = Math.max(...keys), lo = Math.max(Math.min(...keys), hi - 35);
  const out = []; for (let k = Math.min(lo, hi - 5); k <= hi; k++) out.push({ k, ...(by.get(k) || { t:0, v:0 }) });
  return out;
}
const monthName = k => new Date(Math.floor(k / 12), k % 12, 1).toLocaleDateString(undefined, { month:'short', year:'numeric' });
function drawActivity(e) {
  const fig = $('#chart'); if (!fig || !fig.clientWidth) return;
  const data = activity(e), W = fig.clientWidth, H = fig.clientHeight, pad = 18;
  const max = Math.max(1, ...data.map(d => d.t + d.v)), bw = (W - 4) / data.length, gap = Math.min(4, bw * .25);
  const y = v => (H - pad - 4) * v / max;
  let s = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><line x1="0" x2="${W}" y1="${H - pad + .5}" y2="${H - pad + .5}" stroke="#30303a"/>`;
  data.forEach((d, i) => {
    const x = 2 + i * bw, w = Math.max(1, bw - gap), ht = y(d.t), hv = y(d.v), b0 = H - pad;
    if (d.t) s += `<rect x="${x}" y="${b0 - ht}" width="${w}" height="${ht}" rx="2" fill="#ff5500"/>`;
    if (d.v) s += `<rect x="${x}" y="${b0 - ht - hv}" width="${w}" height="${hv}" rx="2" fill="#8fa3ff"/>`;
    s += `<rect class="b" x="${x}" y="0" width="${bw}" height="${H - pad}" fill="transparent" data-i="${i}"/>`;
  });
  const lbls = [...new Set(W < 420 ? [0, data.length - 1] : [0, Math.floor(data.length / 2), data.length - 1])];
  lbls.forEach(i => { const x = 2 + i * bw + bw / 2; s += `<text x="${Math.min(Math.max(x, 26), W - 26)}" y="${H - 3}" fill="#a3a3b2" font-size="11" text-anchor="middle">${esc(monthName(data[i].k))}</text>`; });
  fig.innerHTML = s + '</svg>';
  const sub = $('#chartSub'), total = data.reduce((a, d) => a + d.t + d.v, 0), months = data.filter(d => d.t + d.v).length;
  const def = `${total} game${total === 1 ? '' : 's'} across ${months} month${months === 1 ? '' : 's'} · hover a bar`;
  sub.textContent = def;
  const show = i => { const d = data[i]; sub.textContent = `${monthName(d.k)}: ${d.t + d.v} game${d.t + d.v === 1 ? '' : 's'} (${d.t} as teammates, ${d.v} as opponents)`; };
  fig.onpointermove = ev => { const r = ev.target.closest?.('rect.b'); if (r) show(+r.dataset.i); };
  fig.onpointerdown = fig.onpointermove;
  fig.onpointerleave = () => { sub.textContent = def; };
  fig.setAttribute('aria-label', `Games together per month: ${data.filter(d => d.t + d.v).map(d => `${monthName(d.k)} ${d.t + d.v}`).join(', ')}`);
}
function mapsBox(e) {
  const by = new Map(); let loaded = 0;
  for (const g of e.games) { const mp = mapOf(g.m.id); if (!mp) continue; loaded++; const r = won(g.m);
    for (const x of mp) { const o = by.get(x) || { w:0, l:0 }; if (r === true) o.w++; else if (r === false) o.l++; by.set(x, o); } }
  const rows = [...by.entries()].sort((a, b) => (b[1].w + b[1].l) - (a[1].w + a[1].l)).slice(0, 7);
  const pending = e.games.slice(0, S.statLimit).filter(g => !S.stats.has(g.m.id) && !S.eloBy.has(g.m.id)).length;
  return `<h3>Maps</h3><p class="sub">${pending ? `<span class="spin" aria-hidden="true"></span> Loading ${pending} match${pending > 1 ? 'es' : ''}…` : 'Your W–L on each map · select to filter'}</p>
    <div class="maps">${rows.length ? rows.map(([mp, o]) => { const n = o.w + o.l, wr = n ? Math.round(100 * o.w / n) : 0;
      return `<button type="button" class="maprow" data-map="${esc(mp)}" aria-pressed="${S.f.map === mp}" aria-label="${esc(mp)}: ${o.w} wins, ${o.l} losses. Filter by this map">
        <span>${esc(mp)}</span><span class="mb" aria-hidden="true"><i style="width:${wr}%"></i></span><span aria-hidden="true">${o.w}–${o.l}</span></button>`; }).join('')
      : `<p class="hint">${loaded || !pending ? 'No map data.' : 'Loading…'}</p>`}</div>`;
}
function verdictOf(e, myAll) {
  const n = e.tw + e.tl, wrT = n ? 100 * e.tw / n : null, base = myAll?.wr;
  if (e.vs >= 3 && e.vl / Math.max(1, e.vw + e.vl) >= .65) return ['Nemesis', '#c77dff'];
  if (e.vs >= 3 && e.vw / Math.max(1, e.vw + e.vl) >= .65) return ['Your victim', '#8fa3ff'];
  if (n >= 5 && base != null && wrT >= base + 10) return ['Lucky charm', '#3dd47f'];
  if (n >= 5 && base != null && wrT <= base - 10) return ['Bad omen', '#ff5c6c'];
  if (n >= 10) return ['Regular duo', '#ff7a33'];
  return null;
}
function synergy(e, myAll) {
  const tm = e.games.filter(g => g.team).map(g => S.eloBy.get(g.m.id)).filter(Boolean);
  const vs = e.games.filter(g => !g.team).map(g => S.eloBy.get(g.m.id)).filter(Boolean);
  const T = agg(tm), V = agg(vs);
  if (!T && !V) return '';
  const k = (v, label, delta, fmt = x => x) => `<div class="kpi"><div class="v">${v}</div><div class="k">${label}</div>${delta != null && !isNaN(delta) ? `<div class="delta ${cls(delta)}">${fmt(delta)} vs your usual</div>` : ''}</div>`;
  const preN = tm.filter(x => x.pre).length;
  return `<div class="sec" id="p-syn" data-secid><h3>Synergy</h3><p class="lead">How you play with and against ${esc(e.nick)}, compared with your average.</p><div class="syn">
    ${T ? k(pct(T.wr), `your win rate with them (${T.n})`, T.wr - myAll.wr, v => `${v > 0 ? '+' : ''}${Math.round(v)} pts`) : ''}
    ${T ? k(f2(T.kd), 'your K/D with them', T.kd - myAll.kd, v => `${v > 0 ? '+' : ''}${v.toFixed(2)}`) : ''}
    ${T && T.adr != null ? k(f1(T.adr), 'your ADR with them', T.adr - myAll.adr, v => `${v > 0 ? '+' : ''}${v.toFixed(1)}`) : ''}
    ${T ? k(`<span class="${cls(T.elo)}">${sgn(T.elo)}</span>`, 'elo won/lost together') : ''}
    ${T ? k(preN, 'games queued as a party') : ''}
    ${V ? k(f2(V.kd), `your K/D against them (${V.n})`, V.kd - myAll.kd, v => `${v > 0 ? '+' : ''}${v.toFixed(2)}`) : ''}
    ${V ? k(`<span class="${cls(V.elo)}">${sgn(V.elo)}</span>`, 'elo won/lost against them') : ''}
  </div></div>`;
}
function compareBox(e) {
  const a = S.life?.lifetime || {}, b = e.life;
  const mg = S.me.prof?.games?.[S.game] || {}, tg = e.prof?.games?.[S.game] || {};
  if (!b) return `<div class="sec" id="p-h2h" data-secid><h3>Head to head</h3><div class="skel"></div></div>`;
  const lf = (o, k) => o[k] != null && o[k] !== '' ? +o[k] : null;
  const lp = (o, k) => lf(o, k) == null ? null : lf(o, k) * 100;
  const rows = [
    ['Elo', mg.faceit_elo, tg.faceit_elo, v => v ?? '—'],
    ['Matches', lf(a, 'Matches'), lf(b, 'Matches'), v => v?.toLocaleString() ?? '—'],
    ['Win rate', lf(a, 'Win Rate %'), lf(b, 'Win Rate %'), pct],
    ['Avg K/D', lf(a, 'Average K/D Ratio'), lf(b, 'Average K/D Ratio'), f2],
    ['ADR', lf(a, 'ADR'), lf(b, 'ADR'), f1],
    ['Headshot %', lf(a, 'Average Headshots %'), lf(b, 'Average Headshots %'), pct],
    ['Entry success', lp(a, 'Entry Success Rate'), lp(b, 'Entry Success Rate'), pct],
    ['1v1 win rate', lp(a, '1v1 Win Rate'), lp(b, '1v1 Win Rate'), pct],
    ['Longest win streak', lf(a, 'Longest Win Streak'), lf(b, 'Longest Win Streak'), v => v ?? '—'],
  ].filter(r => r[1] != null || r[2] != null);
  let you = 0, them = 0;
  const body = rows.map(([l, x, y, fmt]) => { const ok = x != null && y != null && !isNaN(x) && !isNaN(y) && String(fmt(x)) !== String(fmt(y)); if (ok && l !== 'Matches') (x > y ? you++ : them++);
    return `<tr><td>${l}</td><td class="${ok && x > y ? 'better' : ''}">${fmt(x)}</td><td class="${ok && y > x ? 'better' : ''}">${fmt(y)}</td></tr>`; }).join('');
  return `<div class="sec box" id="p-h2h" data-secid><h3>Head to head</h3><p class="sub">FACEIT lifetime stats · you lead in ${you}, they lead in ${them}</p>
    <table class="cmp"><thead><tr><th>Stat</th><th>You</th><th>${esc(e.nick)}</th></tr></thead><tbody>${body}</tbody></table></div>`;
}
function renderDetail(e, partial) {
  const tm = e.games.filter(g => g.team), vs = e.games.filter(g => !g.team);
  const [tw, tl] = rec(tm), [vw, vl] = rec(vs), wr = tw + tl ? Math.round(100 * tw / (tw + tl)) : null;
  const myAll = agg(S.elo);
  const aka = [...e.names.keys()].filter(n => n !== e.nick);
  const list = filtered(e);
  const tg = e.prof?.games?.[S.game];
  const vd = verdictOf(e, myAll);
  const hasElo = S.elo.length > 0;
  const sortTh = (key, label, c = '') => {
    const on = S.sort.key === key;
    return `<th class="${c}" ${on ? `aria-sort="${S.sort.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-sort="${key}">${label}<span aria-hidden="true">${on ? (S.sort.dir > 0 ? ' ▲' : ' ▼') : ''}</span></button></th>`;
  };
  const rows = list.map(g => {
    const m = g.m, r = won(m), st = S.stats.get(m.id), er = S.eloBy.get(m.id), idx = e.games.indexOf(g), open = S.open.has(m.id);
    const mp = mapOf(m.id);
    let map = mp ? esc(mp.join(', ')) : idx < S.statLimit && !S.stats.has(m.id) ? '<span class="spin" role="img" aria-label="loading"></span>' : '—', sc = '';
    if (st) {
      const myT = m.mine === 'faction1' ? m.a.i : m.b.i, opT = m.mine === 'faction1' ? m.b.i : m.a.i;
      sc = st.n === 1 && st.sc[myT] != null ? `${esc(st.sc[myT])}–${esc(st.sc[opT])}` : esc(st.raw);
    }
    const main = `<tr class="m${open ? ' open' : ''}" data-mid="${esc(m.id)}">
      <td class="c-x"><button class="xb" type="button" aria-expanded="${open}" aria-controls="x-${esc(m.id)}" aria-label="Show both teams, ${fmtDate(m.t)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></td>
      <td class="c-date">${fmtDate(m.t)}<small class="comp">${esc(m.c)}</small></td><td class="c-map">${map}</td><td class="c-score num">${sc}</td>
      <td class="c-side">${g.team ? '<span class="tag">Teammate</span>' : '<span class="tag vs">Opponent</span>'}${typeTag(m)}${g.team && er?.pre ? ' <span class="tag pre">Party</span>' : ''}</td>
      <td class="c-res"><span class="res ${r === true ? 'W' : r === false ? 'L' : ''}">${r === true ? 'Win' : r === false ? 'Loss' : '—'}</span></td>
      ${hasElo ? `<td class="c-elo num ${cls(er?.d)}">${er?.d != null ? sgn(er.d) : ''}</td>` : ''}
      <td class="c-you num">${esc(kdOf(st, S.me.id, true, m.id))}</td><td class="c-them num">${esc(kdOf(st, e.id))}</td>
      <td class="c-room">${m.u ? `<a href="${esc(m.u)}" target="_blank" rel="noopener">Room<span class="sr"> on FACEIT, opens in new tab</span> ↗</a>` : ''}</td></tr>`;
    if (!open) return main;
    const team = (t, label) => `<div><h4>${esc(label)}</h4><ul>${t.p.map(([id, nick]) => {
      const c = id === S.me.id ? 'me' : id === e.id ? 'them' : '';
      const name = id === S.me.id || id === e.id || !S.index.has(id) ? `<b>${esc(nick)}</b>` : `<button type="button" data-goto="${esc(id)}">${esc(nick)}</button>`;
      return `<li class="${c}">${name}<span class="kd">${esc(kdOf(st, id, id === S.me.id, m.id))}</span></li>`; }).join('')}</ul></div>`;
    const mineT = m.mine === 'faction1' ? m.a : m.b, oppT = m.mine === 'faction1' ? m.b : m.a;
    return main + `<tr class="exp" id="x-${esc(m.id)}"><td colspan="11"><div class="roster">${team(mineT, 'Your team · ' + mineT.n)}${team(oppT, 'Enemy team · ' + oppT.n)}</div></td></tr>`;
  }).join('');
  const chip = (grp, val, label) => `<button type="button" class="chip" data-f="${grp}" data-v="${val}" aria-pressed="${S.f[grp] === val}">${label}</button>`;
  const mapsAvail = [...new Set(e.games.flatMap(g => mapOf(g.m.id) || []))].sort();
  const focusKey = partial ? focusSignature() : null;
  $('#detail').innerHTML = `
    <div class="dhead">
      <button class="btn ghost icon back" type="button" id="back" aria-label="Back to player list"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>
      ${avatar(e.nick, e.avatar, 'lg')}
      <div class="who"><h2 id="dName">${esc(e.nick)}</h2>
        <div class="meta">${tg ? `${lvBadge(tg.skill_level, 'sm')}<span>${tg.faceit_elo} elo${tg.region ? ' · ' + esc(tg.region) : ''}</span>` : ''}${vd ? `<span class="verdict" style="color:${vd[1]}">${vd[0]}</span>` : ''}</div>
        ${aka.length ? `<div class="aka">Also played as ${aka.map(esc).join(', ')}</div>` : ''}</div>
      <div class="links">
        <a class="btn ghost" href="https://www.faceit.com/en/players/${encodeURIComponent(e.nick)}" target="_blank" rel="noopener" aria-label="FACEIT profile, opens in new tab">${icon('ext')}<span class="bl">FACEIT profile</span></a>
        <button class="btn ghost" type="button" id="share" aria-label="Copy link">${icon('link')}<span class="bl">Copy link</span></button>
      </div>
    </div>
    ${secnav([['p-overview', 'Overview'], ...(hasElo ? [['p-syn', 'Synergy']] : []), ['p-act', 'Activity'], ['p-h2h', 'Head to head'], ['p-matches', 'Matches']])}
    <div class="kpis" id="p-overview" data-secid>
      <div class="kpi"><div class="v">${e.games.length}</div><div class="k">games together</div></div>
      <div class="kpi"><div class="v">${wr == null ? '—' : wr + '%'}</div><div class="k">win rate as teammates · <span class="W">${tw}</span>–<span class="L">${tl}</span></div>
        ${wr == null ? '' : `<div class="bar" role="meter" aria-valuenow="${wr}" aria-valuemin="0" aria-valuemax="100" aria-label="Win rate as teammates"><span style="width:${wr}%"></span></div>`}</div>
      <div class="kpi"><div class="v"><span class="W">${vw}</span>–<span class="L">${vl}</span></div><div class="k">your record against them</div></div>
      <div class="kpi"><div class="v sm">${fmtShort(e.last)}</div><div class="k">last game · first ${fmtDate(e.first)}</div></div>
    </div>
    ${hasElo ? synergy(e, myAll) : ''}
    <div class="sec grid2" id="p-act" data-secid>
      <div class="box"><h3>Activity</h3><p class="sub" id="chartSub" aria-live="polite"></p><div class="fig" id="chart" role="img"></div>
        <div class="legend" aria-hidden="true"><span><i style="background:#ff5500"></i>Teammates</span><span><i style="background:#8fa3ff"></i>Opponents</span></div></div>
      <div class="box">${mapsBox(e)}</div>
    </div>
    ${compareBox(e)}
    <div class="sec" id="p-matches" data-secid><h3>Every match together</h3><p class="lead">Select a match to see both teams. Click a name to jump to that player.</p>
    <div class="toolbar" role="group" aria-label="Filter matches">
      <div class="chips" role="group" aria-label="Side">${chip('side', 'all', 'All')}${chip('side', 'team', `Teammate · ${tm.length}`)}${chip('side', 'vs', `Opponent · ${vs.length}`)}</div>
      <div class="chips" role="group" aria-label="Result">${chip('res', 'all', 'Any result')}${chip('res', 'win', 'Wins')}${chip('res', 'loss', 'Losses')}</div>
      <label class="sr" for="mapSel">Map</label>
      <select id="mapSel"><option value="all">All maps</option>${mapsAvail.map(mp => `<option value="${esc(mp)}"${S.f.map === mp ? ' selected' : ''}>${esc(mp)}</option>`).join('')}</select>
      <span class="count" role="status">${list.length} of ${e.games.length} matches</span>
    </div>
    <div class="scroll">
    <table class="tbl mt">
      <caption class="sr">Matches with ${esc(e.nick)}.</caption>
      <thead><tr><th><span class="sr">Expand</span></th>${sortTh('date', 'Date')}${sortTh('map', 'Map')}<th class="num">Score</th><th>Side</th><th>Result</th>${hasElo ? sortTh('elo', 'Elo', 'num') : ''}${sortTh('you', 'Your K-D', 'num')}${sortTh('them', esc(e.nick) + ' K-D', 'num')}<th><span class="sr">Match room</span></th></tr></thead>
      <tbody>${rows || `<tr><td colspan="11" class="empty">No matches with these filters.<br><button class="btn ghost" type="button" id="resetF" style="margin-top:10px">Reset filters</button></td></tr>`}</tbody>
    </table></div>
    ${e.games.length > S.statLimit ? `<div class="more"><button class="btn ghost" id="more" type="button">Load scores for ${Math.min(120, e.games.length - S.statLimit)} older games</button></div>` : ''}</div>`;
  if (focusKey) restoreFocus(focusKey);
  drawActivity(e);
  spy();
  setNav('players');
}
function focusSignature() {
  const a = document.activeElement; if (!a || !$('#detail').contains(a)) return null;
  if (a.id) return '#' + a.id;
  for (const k of ['sort', 'f', 'map', 'range', 'msort']) if (a.dataset[k] != null) return `[data-${k}="${CSS.escape(a.dataset[k])}"]` + (k === 'f' ? `[data-v="${CSS.escape(a.dataset.v)}"]` : '');
  const tr = a.closest('tr.m'); if (tr) return `tr.m[data-mid="${CSS.escape(tr.dataset.mid)}"] .xb`;
  return null;
}
function restoreFocus(sel) { try { $('#detail').querySelector(sel)?.focus({ preventScroll:true }); } catch {} }

/* ---------- detail interactions ---------- */
$('#detail').addEventListener('click', ev => {
  const t = ev.target;
  const go = t.closest('[data-goto]'); if (go) { select(go.dataset.goto); $('#detail').scrollIntoView({ behavior:'smooth', block:'start' }); return; }
  if (t.closest('#share')) {
    const url = location.href;
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(() => toast('Link copied'), () => toast(url));
    else toast(url);
    return;
  }
  if (t.closest('#back')) { $('#app').classList.remove('detail-open'); setNav('players'); scrollTo({ top: 0 }); return; }
  const rg = t.closest('[data-range]'); if (rg) { S.eloRange = rg.dataset.range; $$('[data-range]').forEach(b => b.setAttribute('aria-pressed', b === rg)); drawElo(); return; }
  const msb = t.closest('[data-msort]'); if (msb) { const k = msb.dataset.msort; S.mapSort = S.mapSort.key === k ? { key:k, dir:-S.mapSort.dir } : { key:k, dir: k === 'map' ? 1 : -1 }; const y = scrollY; renderDash(); scrollTo({ top:y }); restoreFocus(`[data-msort="${k}"]`); return; }
  const hc = t.closest('[data-heat]'); if (hc) { $('#heatSub').textContent = hc.dataset.heat; return; }
  const e = S.index.get(S.sel); if (!e) return;
  const chip = t.closest('[data-f]'); if (chip) { S.f[chip.dataset.f] = chip.dataset.v; chip.focus(); renderDetail(e, true); return; }
  const mr = t.closest('.maprow[data-map]'); if (mr) { S.f.map = S.f.map === mr.dataset.map ? 'all' : mr.dataset.map; mr.focus(); renderDetail(e, true); return; }
  const so = t.closest('[data-sort]'); if (so) { const k = so.dataset.sort; S.sort = S.sort.key === k ? { key:k, dir:-S.sort.dir } : { key:k, dir: k === 'map' ? 1 : -1 }; so.focus(); renderDetail(e, true); return; }
  if (t.closest('#more')) { S.statLimit += 120; renderDetail(e, true); loadStats(e, S.token); return; }
  if (t.closest('#resetF')) { S.f = { side:'all', res:'all', map:'all' }; renderDetail(e, true); return; }
  if (t.closest('a')) return;
  const tr = t.closest('tr.m'); if (tr) {
    const id = tr.dataset.mid; S.open.has(id) ? S.open.delete(id) : S.open.add(id);
    tr.querySelector('.xb').focus({ preventScroll:true }); renderDetail(e, true);
  }
});
$('#detail').addEventListener('pointerover', ev => { const hc = ev.target.closest?.('[data-heat]'); if (hc) $('#heatSub').textContent = hc.dataset.heat; });
$('#detail').addEventListener('focusin', ev => { const hc = ev.target.closest?.('[data-heat]'); if (hc) $('#heatSub').textContent = hc.dataset.heat; });
$('#detail').addEventListener('change', ev => { if (ev.target.id === 'mapSel') { S.f.map = ev.target.value; renderDetail(S.index.get(S.sel), true); } });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && $('#app').classList.contains('detail-open') && matchMedia('(max-width:900px)').matches && !/INPUT/.test(document.activeElement.tagName)) $('#back')?.click(); });
const ro = new ResizeObserver(() => { if (S.sel) { const e = S.index.get(S.sel); if (e) drawActivity(e); } else drawElo(); });
ro.observe($('#detail'));
const openDash = () => { renderDash(); if (matchMedia('(max-width:900px)').matches) scrollTo({ top:0 }); $('#detail').focus({ preventScroll:true }); };
$('#hdDash').addEventListener('click', openDash);
$('#meChip').addEventListener('click', openDash);

/* =========================================================
   LOADING
   ========================================================= */
let busy = false;
function setProg(txt) { $('#prog').classList.toggle('hidden', !txt); $('#progTxt').textContent = txt || ''; }
async function loadMe(meP, game, withNick) {
  if (busy) return; busy = true;
  $('#meErr').textContent = ''; $('#meSug').innerHTML = '';
  $('#meBtn').disabled = true; setProg('Looking up player…'); announce('Looking up player');
  try {
    const me = await resolvePlayer(meP.kind === 'text' ? { kind:'nickname', value:meP.value } : meP);
    if (!me) {
      const sr = meP.kind === 'text' ? await api('search/players', { nickname: meP.value, game, limit: 8 }).catch(() => null) : null;
      const items = sr?.items || [];
      $('#meSug').innerHTML = items.length ? `<span class="hint" style="width:100%">Did you mean:</span>` + items.map(x => `<button type="button" class="btn ghost" data-id="${esc(x.player_id)}">${esc(x.nickname)}</button>`).join('') : '';
      throw new Error('No FACEIT player with that exact nickname (it is case-sensitive).' + (items.length ? '' : ' Try pasting your profile link.'));
    }
    S.me = { id: me.player_id, nick: me.nickname, av: me.avatar || '', prof: me }; S.game = game;
    S.index = new Map(); S.elo = []; S.eloAll = null; S.matches = []; S.matchesAll = null; S.life = null;
    store.set('ftf:me', { id: me.player_id, game });
    // Show cached data instantly if we have it; fetch updates in the background.
    const cachedH = store.get(`ftf:h2:${me.player_id}:${game}`), cachedE = store.get(`ftf:e:${me.player_id}:${game}`);
    const fromCache = Array.isArray(cachedH) && cachedH.length > 0;
    if (fromCache) {
      S.matchesAll = cachedH.sort((x, y) => y.t - x.t); S.eloAll = (cachedE || []).sort((x, y) => x.t - y.t);
      buildIndex(); updateChip();
      api(`players/${S.me.id}/stats/${game}`).then(d => { S.life = d; if (!S.sel) rerenderCurrent(); }).catch(() => {});
      setTimeout(async () => { try { const n = await syncAll(false, true); if (n) rerenderCurrent(); } catch {} setProg(''); }, 0);
    } else await syncAll(true);
    $('#setup').classList.add('hidden'); $('#app').classList.remove('hidden');
    ['#meChip', '#refresh', '#change', '#bnav', '#hdDash'].forEach(s => $(s).classList.remove('hidden'));
    $('#meNick').textContent = S.me.nick; $('#meAv').outerHTML = avatar(S.me.nick, S.me.av, 'sm', 'meAv');
    renderList();
    announce(`Loaded ${S.matches.length} matches with ${S.index.size} players`);
    const e = withNick ? findByNick(withNick) : null;
    if (e) select(e.id);
    else { renderDash();
      if (withNick) { $('#q').value = withNick; renderList(); exactLookup(); $('#app').classList.remove('detail-open'); } }
  } catch (e) {
    $('#meErr').textContent = e.message; $('#meIn').focus();
  }
  setProg(''); $('#meBtn').disabled = false; busy = false;
}
async function syncAll(initial, silent) {
  const before = S.matches.length;
  S.lastSync = Date.now();
  let hN = 0, eN = 0;
  const prog = () => setProg(`Loading… ${hN.toLocaleString()} matches · ${eN.toLocaleString()} elo records`);
  const [h] = await Promise.all([
    syncHistory(n => { hN = n; prog(); }),
    syncElo(n => { eN = n; prog(); }).then(() => { eloRetry.n = 0; }).catch(() => { S.eloOk = false; scheduleEloRetry(); }),
    api(`players/${S.me.id}/stats/${S.game}`).then(d => { S.life = d; }).catch(() => {}),
    initial ? null : api('players/' + S.me.id).then(d => { if (d) { S.me.prof = d; S.me.av = d.avatar || S.me.av; } }).catch(() => {}),
  ]);
  buildIndex();
  updateChip();
  const added = S.matches.length - before;
  if (!initial && (added || !silent)) toast(added ? `${added} new match${added > 1 ? 'es' : ''} added` : 'You\'re up to date');
  return added;
}
function updateChip() {
  const pk = S.elo.reduce((m, x) => x.e != null && x.e > m ? x.e : m, -Infinity), cur = S.me.prof?.games?.[S.game]?.faceit_elo ?? S.elo.at(-1)?.e;
  const gapTxt = isFinite(pk) && cur != null ? (cur >= pk ? ' · at peak' : ` · ${sgn(cur - pk)} from peak`) : '';
  $('#meChip').title = 'Stats count matchmaking and club matches only. Tournaments still count for who you played with.';
  $('#meInfo').textContent = `${matchCount().main.toLocaleString()} matches${cur != null ? ` · ${cur} elo` : ''}${gapTxt}`;
}
async function syncHistory(onProg) {
  const ck = `ftf:h2:${S.me.id}:${S.game}`, cached = store.get(ck) || [];
  const from = cached.length ? Math.max(START, cached.reduce((a, m) => Math.max(a, m.t), 0) - 86400) : START;
  const fresh = await fetchHistory(S.me.id, S.game, from, onProg);
  const byId = new Map(cached.map(m => [m.id, m])); for (const m of fresh) byId.set(m.id, m);
  S.matchesAll = [...byId.values()].sort((a, b) => b.t - a.t);
  for (const m of S.matchesAll) delete m.mine;
  if (!store.set(ck, S.matchesAll)) toast('Too many matches to cache. They will reload on each visit.');
}
async function syncElo(onProg) {
  const ck = `ftf:e:${S.me.id}:${S.game}`, cached = store.get(ck) || [];
  const known = new Set(cached.map(r => r.key));
  const fresh = await fetchElo(S.me.id, S.game, known, onProg);
  const byKey = new Map(cached.map(r => [r.key, r])); for (const r of fresh) byKey.set(r.key, r);
  S.eloAll = [...byKey.values()].sort((a, b) => a.t - b.t);
  S.eloOk = true;
  store.set(ck, S.eloAll);
}

$('#meForm').addEventListener('submit', ev => {
  ev.preventDefault(); const p = parseInput($('#meIn').value);
  if (!p) { $('#meErr').textContent = 'Enter your nickname or profile link.'; $('#meIn').focus(); return; }
  loadMe(p, S.game);
});
$$('.seg [data-game]').forEach(b => b.addEventListener('click', () => { S.game = b.dataset.game; $$('.seg [data-game]').forEach(x => x.setAttribute('aria-pressed', x === b)); }));
$('#meSug').addEventListener('click', ev => { const b = ev.target.closest('button[data-id]'); if (b) { $('#meIn').value = b.textContent; loadMe({ kind:'id', value:b.dataset.id }, S.game); } });
$('#refresh').addEventListener('click', async () => {
  const b = $('#refresh'), ic = b.querySelector('svg'); b.disabled = true; ic.style.animation = 'rot 1s linear infinite';
  try { await syncAll(false); renderList(); const e = S.index.get(S.sel); if (e) renderDetail(e, true); else renderDash(); } catch (e) { toast(e.message); }
  setProg(''); b.disabled = false; ic.style.animation = '';
});
$('#change').addEventListener('click', () => {
  $('#app').classList.add('hidden'); $('#setup').classList.remove('hidden');
  ['#meChip', '#refresh', '#change', '#bnav', '#hdDash'].forEach(s => $(s).classList.add('hidden'));
  S.sel = null; S.index = new Map(); S.matches = []; S.matchesAll = null; S.elo = []; S.eloAll = null; clearTimeout(eloRetry.t); eloRetry.n = 0; S.me = null; $('#app').classList.remove('detail-open'); $('#q').value = ''; $('#notice').innerHTML = '';
  $('#detail').innerHTML = '';
  try { history.replaceState(null, '', location.pathname); } catch {}
  $('#meIn').value = ''; $('#meIn').focus();
});

/* ---------- logo = home (dashboard), no reload ---------- */
$('.logo').addEventListener('click', ev => {
  if (!S.me || $('#app').classList.contains('hidden')) return;   // not loaded yet: normal link to the start page
  if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button === 1) return; // let "open in new tab" work
  ev.preventDefault();
  $('#q').value = ''; $('#notice').innerHTML = ''; S.active = -1; renderList();
  renderDash();
  scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  $('#main').focus({ preventScroll: true });
});

/* ---------- section jump links & bottom navigation ---------- */
$('#detail').addEventListener('click', ev => {
  const a = ev.target.closest('[data-jump]'); if (!a) return;
  ev.preventDefault();
  const el = document.getElementById(a.dataset.jump);
  el?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  el?.setAttribute('tabindex', '-1'); el?.focus({ preventScroll: true });
}, true);
$$('.bnav [data-nav]').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.nav === 'dash') { openDash(); scrollTo({ top: 0 }); }
  else { $('#app').classList.remove('detail-open'); setNav('players'); scrollTo({ top: 0 }); }
}));

/* ---------- automatic updates ---------- */
// 1) If elo history fails, retry on its own (20s, 1m, 2m, 5m, then every 10m).
const eloRetry = { n: 0, t: 0 };
function scheduleEloRetry() {
  clearTimeout(eloRetry.t);
  const waits = [20, 60, 120, 300, 600], wait = waits[Math.min(eloRetry.n, waits.length - 1)] * 1000;
  eloRetry.n++;
  eloRetry.t = setTimeout(async () => {
    if (!S.me) return;
    const had = S.elo.length;
    try {
      await syncElo();
      joinElo(); eloRetry.n = 0;
      if (S.elo.length && !had) { toast('Elo history loaded'); rerenderCurrent(); }
    } catch { scheduleEloRetry(); }
  }, wait);
}
function rerenderCurrent() {
  if ($('#app').classList.contains('hidden')) return;
  const y = scrollY;
  renderList();
  const e = S.index.get(S.sel);
  if (e) renderDetail(e, true); else if ($('#detail').innerHTML) renderDash();
  scrollTo({ top: y });
}
// 2) Check for new matches every 5 minutes while the tab is open, and when you come back to it.
let autoBusy = false;
async function autoSync() {
  if (autoBusy || busy || !S.me || $('#app').classList.contains('hidden') || document.visibilityState !== 'visible') return;
  autoBusy = true;
  try { const added = await syncAll(false, true); if (added) rerenderCurrent(); } catch {}
  setProg(''); autoBusy = false;
}
setInterval(autoSync, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - (S.lastSync || 0) > 2 * 60 * 1000) autoSync(); });
addEventListener('online', () => { if (S.me && !S.elo.length) { eloRetry.n = 0; scheduleEloRetry(); } autoSync(); });

/* ---------- start ---------- */
try { for (const k of Object.keys(localStorage)) if (k.startsWith('ftf:h:')) localStorage.removeItem(k); } catch {}   // old cache format
const qs = new URLSearchParams(location.search), saved = store.get('ftf:me');
const g0 = qs.get('game') === 'csgo' ? 'csgo' : (qs.has('me') ? 'cs2' : saved?.game || 'cs2');
S.game = g0; $$('.seg [data-game]').forEach(x => x.setAttribute('aria-pressed', x.dataset.game === g0));
if (qs.get('me')) { $('#meIn').value = qs.get('me'); loadMe({ kind:'nickname', value: qs.get('me') }, g0, qs.get('with')); }
else if (saved?.id) loadMe({ kind:'id', value:saved.id }, g0);
}
