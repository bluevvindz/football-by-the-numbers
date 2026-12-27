// Game-day views: favourite-team theming (every page), the luck field (home), matchup cards (/odds/),
// You're the coach (/coach/) and the playoff race (/race/). Data: /data/gameday.json, built by fbn/gameday.py.
(async () => {

let D;
try { D = await (await fetch('/data/gameday.json')).json(); } catch (e) { document.querySelectorAll('.loading').forEach(x => { x.textContent = 'Could not load the data. Try reloading the page.'; }); return; }
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const T = Object.fromEntries(D.teams.map(t => [t.team, t]));
const pct = p => Math.round(p * 100) + '%';
const LOGOS = document.body.dataset.logos === '1';
// team logos load from outside (never stored here) behind one switch; a failed image falls back to the colour badge
const badge = (t, size) => { const st = `--b1:${esc(t.c1)};--b2:${esc(t.c2)}${size ? `;width:${size}px;height:${size}px;font-size:${Math.round(size / 3)}px;border-width:2px` : ''}`;
  return LOGOS && t.logo ? `<span class="badge logo" style="${st}" aria-hidden="true"><img src="${esc(t.logo)}" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.classList.remove('logo');this.remove()"><span>${esc(t.team)}</span></span>`
    : `<span class="badge" style="${st}" aria-hidden="true"><span>${esc(t.team)}</span></span>`; };
const pctB = p => p > .995 ? '>99%' : p < .005 ? '<1%' : pct(p);
const played = D.games.filter(g => g[3] != null), maxWk = Math.max(...played.map(g => g[0]));

// ---------- favourite team theming (one viewer's convenience: localStorage)
const lum = hex => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
let fav = ''; try { fav = localStorage.getItem('log-fav') || ''; } catch (e) {}
const favSel = $('#fav');
const band = $('#teamband');
const pitch = $('#pitch'), wk = $('#wk'), mEl = $('#cardH'), sitEl = $('#sit'), picksEl = $('#picks');
function theme() {
  const r = document.documentElement.style, t = T[fav];
  favSel.value = fav;
  if (!t) { r.removeProperty('--accent'); r.removeProperty('--t1'); r.removeProperty('--t2'); band.classList.remove('on'); }
  else {
    const acc = [t.c2, t.c1, '#ffc83d'].find(c => lum(c) > .18) || '#ffc83d';   // readable on the dark ground
    r.setProperty('--accent', acc); r.setProperty('--t1', t.c1); r.setProperty('--t2', t.c2);
    band.innerHTML = `${badge(t)}<div><b>${esc(t.name)}</b><br><span>${t.w}-${t.l}${t.tie ? '-' + t.tie : ''} · ${esc(luckText(t.over).toLowerCase())} · ${pctB(t.playoffs)} chance to make the playoffs</span></div><a href="${link('teams/' + t.team.toLowerCase())}">Team page →</a>`;
    band.classList.add('on');
    if (pitch) showCard(t.team);
    if (picksEl && t.conf !== conf) setConf(t.conf);
  }
  document.querySelectorAll('.chip').forEach(c => c.classList.toggle('fav', c.dataset.t === fav));
  document.querySelectorAll('.hbr[data-team]').forEach(r => r.classList.toggle('me', r.dataset.team === fav));
  if (picksEl) drawRace();
}
favSel.addEventListener('change', () => { fav = favSel.value; try { localStorage.setItem('log-fav', fav); } catch (e) {} theme(); });

// ---------- the field
if (pitch) { wk.max = maxWk; wk.value = maxWk; }
let lines = '';
for (let y = 10; y <= 90; y += 10) { const x = 8.333 + y / 100 * 83.333; lines += `<div class="yl" style="left:${x}%"></div>`; if (y % 20 === 0 || y === 50) { const n = y <= 50 ? y : 100 - y; lines += `<div class="ynum" style="left:${x}%">${n}</div><div class="ynum t" style="left:${x}%">${n}</div>`; } }
if (pitch) pitch.innerHTML = `<div class="ez l"><span>UNLUCKY</span></div><div class="ez r"><span>LUCKY</span></div>${lines}<div class="q tl">GOOD,<br>UNLUCKY</div><div class="q tr">GOOD<br>&amp; LUCKY</div><div class="q bl">NOT GOOD,<br>UNLUCKY</div><div class="q br">LUCKY,<br>NOT GOOD</div><div class="side t">▲ Plays better (points added per play)</div><div class="side b">▼ Plays worse</div><div class="mid"></div>` + D.teams.map(t => `<button class="chip" type="button" data-t="${t.team}">${LOGOS && t.logo ? `<img src="${esc(t.logo)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}${t.team}</button>`).join('');
const divs = [...new Set(D.teams.map(t => t.division))];
function standingsThrough(w) {
  const s = Object.fromEntries(D.teams.map(t => [t.team, { w: 0, l: 0, t: 0, pf: 0, pa: 0, g: 0 }]));
  for (const g of played) if (g[0] <= w) {
    const [, h, a, hs, as] = g, H = s[h], A = s[a];
    H.pf += hs; H.pa += as; A.pf += as; A.pa += hs; H.g++; A.g++;
    if (hs > as) { H.w++; A.l++; } else if (hs < as) { A.w++; H.l++; } else { H.t++; A.t++; }
  }
  for (const k in s) { const x = s[k], e = 2.37; x.xw = x.g ? x.g * x.pf ** e / (x.pf ** e + x.pa ** e) : 0; x.over = x.w + x.t / 2 - x.xw; }
  return s;
}
// One source for luck and play thresholds: the field chips, the lists, the card headline and the card's chips all use these.
const LUCK = .75, GOODP = .05;
const luckState = over => over >= LUCK ? 'lk' : over <= -LUCK ? 'ul' : '';
const luckText = over => { const ls = luckState(over); return ls === 'lk' ? `Won ${over.toFixed(1)} more than its points predict` : ls === 'ul' ? `Won ${(-over).toFixed(1)} fewer than its points predict` : 'Record in line with its points'; };
const BASE = document.body.dataset.base ?? '/', link = p => (BASE === '/' ? `/${p}/` : `${BASE}${p}/index.html`);
const netAt = (t, w) => { const r = D.net[t] || {}; let v = 0; for (const k in r) if (+k <= w) v = r[k]; return v; };
const GOOD = 0.25;   // net EPA per play that reaches the sideline
function verdict(over, net) {
  const ls = luckState(over), lucky = ls === 'lk', unlucky = ls === 'ul', good = net >= GOODP, bad = net <= -GOODP;
  if (good && unlucky) return ['Good, and better than its record', 'ul'];
  if (good && lucky) return [over >= 2 ? 'Good, and lucky too' : 'Good, and a little lucky too', 'lk'];
  if (good) return ['Good, and its record is about right', ''];
  if (bad && lucky) return ['Lucky: record is better than its play', 'lk'];
  if (bad && unlucky) return ['Struggling, and unlucky on top', 'ul'];
  if (bad) return ['Struggling, and its record shows it', ''];
  if (lucky) return ['Average play, lucky record', 'lk'];
  if (unlucky) return ['Average play, unlucky record', 'ul'];
  return ['Average, and its record is about right', ''];
}
function drawField() {
  if (!pitch) return;
  const w = +wk.value, s = standingsThrough(w);
  $('#wkl').textContent = w;
  const W = pitch.clientWidth, H = pitch.clientHeight;
  const pts = D.teams.map(t => {
    const over = s[t.team].over, net = netAt(t.team, w);
    return { t: t.team, over, net, x: 8.333 + (50 + Math.max(-2.6, Math.min(2.6, over)) / 2.5 * 50) * .83333, y: 50 - Math.max(-1, Math.min(1, net / GOOD)) * 42 };
  });
  // nudge overlapping chips apart (in pixels), only vertically so the luck position stays exact
  for (let it = 0; it < 40; it++) for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const a = pts[i], b = pts[j], dx = Math.abs(a.x - b.x) / 100 * W, dy = (a.y - b.y) / 100 * H;
    if (dx < 44 && Math.abs(dy) < 24) { const push = (24 - Math.abs(dy)) / 2 / H * 100 * (dy >= 0 ? 1 : -1) || .8; a.y = Math.max(5, Math.min(95, a.y + push)); b.y = Math.max(5, Math.min(95, b.y - push)); }
  }
  for (const o of pts) {
    const el = pitch.querySelector(`[data-t="${o.t}"]`);
    el.style.left = o.x + '%'; el.style.top = o.y + '%';
    el.className = 'chip' + (luckState(o.over) ? ' ' + luckState(o.over) : '') + (o.t === sel ? ' on' : '') + (o.t === fav ? ' fav' : '');
    el.title = `${T[o.t].name}, through Week ${w}: ${s[o.t].w}-${s[o.t].l}${s[o.t].t ? '-' + s[o.t].t : ''}, ${o.over >= 0 ? '+' : ''}${o.over.toFixed(1)} wins vs scoring, ${o.net >= 0 ? '+' : ''}${o.net.toFixed(2)} points per play. ${verdict(o.over, o.net)[0]}.`;
  }
  const groups = [['Better than their record', p => p.net >= GOODP && luckState(p.over) === 'ul'], ['Records ahead of their play', p => p.net < GOODP && luckState(p.over) === 'lk']];
  $('#vlist').innerHTML = groups.map(([h, f]) => { const g = pts.filter(f).sort((a, b) => Math.abs(b.over) - Math.abs(a.over)); return `<div><h3>${h}</h3><p class="dim sm">${g.length ? g.map(p => `<button class="lnk" type="button" data-t="${p.t}">${esc(T[p.t].nickname)}</button> ${s[p.t].w}-${s[p.t].l}${s[p.t].t ? `-${s[p.t].t}` : ''}`).join(' · ') : 'None right now.'}</p></div>`; }).join('');
}
if (pitch) new ResizeObserver(() => drawField()).observe(pitch);
let sel = T[fav] ? fav : D.teams.slice().sort((a, b) => b.over - a.over)[0].team;
function attr(label, v) { return `<div class="attr"><span>${label}</span><span class="v">${v}</span><span class="bar"><i style="width:${(v - 40) / 59 * 100}%;background:var(--accent)"></i></span></div>`; }
const sgn = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
function teamGames(code, w) {
  return played.filter(g => g[0] <= w && (g[1] === code || g[2] === code)).map(g => {
    const home = g[1] === code, us = home ? g[3] : g[4], them = home ? g[4] : g[3];
    return { wk: g[0], opp: home ? g[2] : g[1], home, us, them, res: us > them ? 'W' : us < them ? 'L' : 'T' };
  });
}
function cardHTML(t, w) {
  const W = w != null && w < maxWk ? w : maxWk, partial = W < maxWk;
  if (partial) { const s = standingsThrough(W)[t.team]; t = { ...t, w: s.w, l: s.l, tie: s.t, over: s.over, xw: s.xw, pf: s.pf, pa: s.pa }; }
  const gs = teamGames(t.team, W), close = gs.filter(g => Math.abs(g.us - g.them) <= 8);
  const cw = close.filter(g => g.res === 'W').length, cl = close.filter(g => g.res === 'L').length, ct = close.length - cw - cl;
  const net = netAt(t.team, W), ls = luckState(t.over), n = gs.length;
  const luckTxt = luckText(t.over);
  const chip = (d, cls, txt) => `<button type="button" class="tag drillable${cls ? ' ' + cls : ''}" data-d="${d}" aria-expanded="false">${txt} <span aria-hidden="true">▸</span></button>`;
  return `<div class="tc" data-team="${t.team}" data-w="${W}"><div class="chead"><div>${badge(t)}<div class="tname" style="margin-top:8px">${esc(t.name)}</div><div class="rec">${t.w}-${t.l}${t.tie ? '-' + t.tie : ''}${partial ? ` through Week ${W}` : ''} · ${esc(t.division)}</div></div><div class="ovr">${t.ovr}<small>Overall</small></div></div>
  <div class="attrs">${attr('Offense', t.off)}${attr('Defense', t.def)}${attr('Passing', t.pass)}${attr('Running', t.run)}${attr('Pass defense', t.pdef)}${attr('Run defense', t.rdef)}</div>
  <p style="margin:0 0 8px;font-weight:700">${esc(verdict(t.over, net)[0])}</p>
  <div class="tags">${chip('luck', ls, esc(luckTxt))}${chip('close', '', `One-score games ${cw}-${cl}${ct ? '-' + ct : ''}`)}${chip('play', net >= GOODP ? 'lk' : net <= -GOODP ? 'ul' : '', `Plays ${sgn(net, 2)} pts/play`)}${chip('games', '', `Every game (${n})`)}</div>
  <div class="drill" hidden></div></div>`;
}
function drillHTML(code, W, d) {
  const t = T[code], s = W < maxWk ? standingsThrough(W)[code] : { w: t.w, l: t.l, t: t.tie, pf: t.pf, pa: t.pa, xw: t.xw, over: t.over };
  const gs = teamGames(code, W), n = gs.length;
  const row = g => `<tr><td>${g.wk}</td><td>${g.home ? 'vs' : 'at'} ${esc(T[g.opp].nickname)}</td><td class="n"><b class="${g.res === 'W' ? 'w' : g.res === 'L' ? 'l' : ''}">${g.res}</b> ${g.us}-${g.them}</td></tr>`;
  const tbl = list => list.length ? `<div class="scroll"><table><thead><tr><th>Week</th><th>Opponent</th><th class="n">Result</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>` : '<p class="dim sm">None yet.</p>';
  if (d === 'luck') return `<p>${esc(t.nickname)} scored ${s.pf} and allowed ${s.pa} in ${n} games. Teams with those points usually go about <b>${s.xw.toFixed(1)}-${(n - s.xw).toFixed(1)}</b>; they are <b>${s.w}-${s.l}${s.t ? '-' + s.t : ''}</b>, a gap of ${sgn(s.over)} wins. We call a gap of ${LUCK} wins or more lucky or unlucky. Most of a gap usually comes from one-score games, which barely carry over from one half of a season to the next.</p><p class="dim sm">Points formula: points for to the power 2.37, over the sum of both. <a href="${link('lucky')}">Why records drift →</a></p>`;
  if (d === 'close') return `<p>Games decided by 8 points or less:</p>${tbl(gs.filter(g => Math.abs(g.us - g.them) <= 8))}`;
  if (d === 'play') { const all = D.teams.map(x => [x.team, netAt(x.team, W)]).sort((a, b) => b[1] - a[1]), rk = all.findIndex(x => x[0] === code) + 1, v = netAt(code, W);
    return `<p>Expected points added per play, offense minus defense, through Week ${W}: <b>${sgn(v, 3)}</b>, #${rk} of 32. This is how well a team plays snap to snap, before luck in close games. We call ${sgn(GOODP, 2)} or better good and ${sgn(-GOODP, 2)} or worse struggling.</p><p class="dim sm">Ratings above are on a scale where 75 is league average; they use the same play-by-play.</p>`; }
  return tbl(gs);
}
document.addEventListener('click', e => {
  const b = e.target.closest('.tag.drillable'); if (!b) return;
  const tc = b.closest('.tc'), box = tc.querySelector('.drill'), open = b.getAttribute('aria-expanded') === 'true';
  tc.querySelectorAll('.tag.drillable').forEach(x => x.setAttribute('aria-expanded', 'false'));
  if (open) { box.hidden = true; return; }
  b.setAttribute('aria-expanded', 'true'); box.innerHTML = drillHTML(tc.dataset.team, +tc.dataset.w, b.dataset.d); box.hidden = false;
});
function showCard(code) {
  sel = code; const t = T[code];
  $('#tcard').innerHTML = cardHTML(t, +wk.value) + (+wk.value < maxWk ? '<p class="dim sm">Ratings are as of today; record and luck are as of the week shown.</p>' : '') + `<div class="ctrl"><button class="btn go" type="button" id="toMatch">Put in a matchup</button><button class="btn" type="button" id="toFav">Make my team</button></div>`;
  $('#toMatch').onclick = () => { const other = T[fav] && fav !== code ? fav : D.teams.filter(x => x.team !== code).sort((a, b) => b.ovr - a.ovr)[0].team; location.href = `/odds/?h=${code}&a=${other}`; };
  $('#toFav').onclick = () => { favSel.value = code; favSel.dispatchEvent(new Event('change')); };
  drawField();
}
if (pitch) pitch.addEventListener('click', e => { const c = e.target.closest('.chip'); if (c) showCard(c.dataset.t); });
document.addEventListener('click', e => { const c = e.target.closest('.lnk'); if (c && pitch) showCard(c.dataset.t); });
if (pitch) wk.addEventListener('input', () => { drawField(); if (sel) $('#tcard').firstChild && showCardOnly(sel); });
function showCardOnly(code) { const t = T[code]; const keep = $('#tcard .ctrl'); $('#tcard').innerHTML = cardHTML(t, +wk.value) + (+wk.value < maxWk ? '<p class="dim sm">Ratings are as of today; record and luck are as of the week shown.</p>' : ''); if (keep) $('#tcard').append(keep); }
let timer = null;
if (pitch) $('#play').onclick = () => {
  if (timer) { clearInterval(timer); timer = null; $('#play').textContent = '▶ Replay the season'; return; }
  wk.value = 2; drawField(); $('#play').textContent = '❚❚ Pause';
  timer = setInterval(() => { if (+wk.value >= maxWk) { clearInterval(timer); timer = null; $('#play').textContent = '▶ Replay the season'; return; } wk.value = +wk.value + 1; drawField(); }, 800);
};

// ---------- matchup
const M = D.model;
let neutral = false;
function prob(h, a) {
  const dr = M.elo[h] + (neutral ? 0 : M.hfa_elo) - M.elo[a], pe = 1 / (1 + 10 ** (-dr / 400)), c = M.coef;
  // a hypothetical game on equal rest (the playoff race uses each scheduled game's real rest)
  const z = (neutral ? 0 : c.home) + c.logit_elo * Math.log(pe / (1 - pe)) + c.epa_diff * (M.epa[h] - M.epa[a]);
  return 1 / (1 + Math.exp(-z));
}
if (mEl) {   // start from ?h=&a= (links from team cards), else your team against the top-rated other team
  const q = new URLSearchParams(location.search), h0 = T[q.get('h')] ? q.get('h') : T[fav] ? fav : null;
  if (h0) { $('#mh').value = h0; const a0 = T[q.get('a')] && q.get('a') !== h0 ? q.get('a') : D.teams.filter(x => x.team !== h0).sort((a, b) => b.ovr - a.ovr)[0].team; $('#ma').value = a0; }
}
function drawMatch() {
  const h = T[$('#mh').value], a = T[$('#ma').value], p = prob(h.team, a.team);
  $('#cardH').innerHTML = cardHTML(h); $('#cardA').innerHTML = cardHTML(a);
  $('#ph').textContent = `${h.team} ${pct(p)}`; $('#pa').textContent = `${pct(1 - p)} ${a.team}`;
  const fp = Math.max(p, 1 - p), fav_ = p >= .5 ? h : a;
  $('#mtxt').textContent = h.team === a.team ? 'Pick two different teams.' : Math.abs(p - .5) < .03 ? 'A coin flip.' : `${fav_.name} win about ${Math.round(fp * 10)} times in 10${neutral ? ' on a neutral field' : ''}, if both teams had the same rest.`;
  $('#sim').disabled = h.team === a.team;
  $('#simout').innerHTML = '';
  // each side in its own team's colours, clashing at a seam that leans toward the favourite
  const seam = 50 + (p - .5) * 40, mb = $('#matchup');
  mb.style.background = `linear-gradient(100deg, color-mix(in srgb,${h.c1} 70%,#050806) 0%, color-mix(in srgb,${h.c1} 45%,#050806) ${seam - 8}%, ${h.c2} ${seam - .6}%, #050806 ${seam}%, ${a.c2} ${seam + .6}%, color-mix(in srgb,${a.c1} 45%,#050806) ${seam + 8}%, color-mix(in srgb,${a.c1} 70%,#050806) 100%)`;
  const row = (lb, x, y) => `<div class="cmprow"><div class="a"><span class="bar" style="max-width:220px"><i style="width:${(x - 40) / 59 * 100}%;background:${esc(h.c1 === '#000000' ? h.c2 : h.c1)}"></i></span>&nbsp;<b>${x}</b></div><div class="lb">${lb}</div><div style="display:flex;align-items:center;gap:6px"><b>${y}</b><span class="bar" style="flex:1;max-width:220px"><i style="width:${(y - 40) / 59 * 100}%;background:${esc(a.c1 === '#000000' ? a.c2 : a.c1)}"></i></span></div></div>`;
  $('#cmp').innerHTML = `<h3 style="text-align:center;margin-top:18px">Where the edges are</h3>` + row(`${h.team} pass vs ${a.team} pass D`, h.pass, a.pdef) + row(`${h.team} run vs ${a.team} run D`, h.run, a.rdef) + row(`${h.team} pass D vs ${a.team} pass`, h.pdef, a.pass) + row(`${h.team} run D vs ${a.team} run`, h.rdef, a.run);
}
if (mEl) ['#mh', '#ma'].forEach(s => $(s).addEventListener('change', drawMatch));
const setV = n => { neutral = n; $('#vh').setAttribute('aria-pressed', !n); $('#vn').setAttribute('aria-pressed', n); drawMatch(); };
if (mEl) { $('#vh').onclick = () => setV(false); $('#vn').onclick = () => setV(true); }
const randn = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
function probit(p) { let lo = -6, hi = 6; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2, c = .5 * (1 + erf(m / Math.SQRT2)); c < p ? lo = m : hi = m; } return (lo + hi) / 2; }
function erf(x) { const t = 1 / (1 + .3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; }
if (mEl) $('#sim').onclick = () => {
  const h = T[$('#mh').value], a = T[$('#ma').value], p = prob(h.team, a.team);
  const gH = h.w + h.l + h.tie || 1, gA = a.w + a.l + a.tie || 1, mu = 13.5 * probit(p), tot = h.w + h.l + h.tie && a.w + a.l + a.tie ? (h.pf / gH + a.pa / gA + a.pf / gA + h.pa / gH) / 2 : 44;
  const bins = Array(29).fill(0); let hw = 0; const finals = {};
  for (let i = 0; i < 1000; i++) {
    let m = Math.round(mu + 13.5 * randn()); if (m === 0) { i--; continue; }   // NFL ties are rare: redraw
    const T_ = Math.max(Math.abs(m) + 3, Math.round(tot + 10 * randn())), hs = Math.round((T_ + m) / 2), as = hs - m;
    if (m > 0) hw++; bins[m > 0 ? Math.max(0, 13 - Math.min(13, Math.floor((m - 1) / 2.5))) : 15 + Math.min(13, Math.floor((-m - 1) / 2.5))]++;
    if (Math.abs(m) <= 8) finals.one = (finals.one || 0) + 1; if (Math.abs(m) >= 14) finals.big = (finals.big || 0) + 1;
  }
  const bright = t => [t.c1, t.c2, '#ffc83d'].find(c => lum(c) > .1) || '#ffc83d', hc = bright(h), ac = bright(a) === bright(h) ? '#cfd8d2' : bright(a);
  const mx = Math.max(...bins);
  $('#simout').innerHTML = `<div class="hist" aria-label="Simulated final margins">${bins.map((b, i) => `<i style="height:${b / mx * 100}%;background:${i < 14 ? hc : i > 14 ? ac : 'transparent'}"></i>`).join('')}</div>
  <div class="dim sm" style="display:flex;justify-content:space-between"><span>${esc(h.team)} by 35</span><span>|</span><span>${esc(a.team)} by 35</span></div>
  <p class="sm" style="margin-top:8px"><b>${esc(h.team)} won ${hw} of 1,000.</b> ${finals.one || 0} were one-score games (8 points or less); ${finals.big || 0} were won by 14 or more.</p>
  <p class="dim sm">Ties are left out. Scores are illustrative: margins drawn around our win chance (spread of 13.5 points, typical for the NFL), totals from each team's scoring this season.</p>`;
};

// ---------- you're the coach
let si = 0, mine = 0, done = 0;
const name = { go: 'Go for it', punt: 'Punt', fg: 'Kick a field goal' };
const ord = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
function spot(s) { return s.yl > 50 ? `${s.off} ${100 - s.yl}` : s.yl === 50 ? '50' : `${s.def} ${s.yl}`; }
function drawSit() {
  const s = D.coach[si], o = T[s.off], df = T[s.def], x = 100 - s.yl;   // x = yards from the offense's own goal line
  const fx = y => 8.333 + y * .83333, fd = Math.min(100, x + s.togo);
  const dots = n => [0, 1, 2].map(i => `<i class="to${i < n ? ' on' : ''}"></i>`).join('');
  const lead = s.score_off - s.score_def, leadTxt = lead > 0 ? `${esc(o.nickname)} lead by ${lead}` : lead < 0 ? `${esc(o.nickname)} trail by ${-lead}` : 'Tied';
  const nums = [10, 20, 30, 40, 50, 60, 70, 80, 90].map(y => `<span class="fn" style="left:${fx(y)}%">${y <= 50 ? y : 100 - y}</span><span class="fl" style="left:${fx(y)}%"></span>`).join('');
  const start = s.drive_plays ? Math.max(0, x - s.drive_yards) : null;
  const goConv = s.hist.go && s.hist.go.conv != null ? pct(s.hist.go.conv) : null;
  $('#sit').innerHTML = `
  <div class="sb">
    <div class="sbt">${badge(o)}<div><b>${esc(o.nickname)}</b><small>${esc(s.rec_off)} · ball</small><span class="tos" aria-label="${s.to_off} timeouts">${dots(s.to_off)}</span></div><span class="sc">${s.score_off}</span></div>
    <div class="sbm"><b>${ord(s.qtr)}</b><span>${esc(s.time)}</span><small>Week ${s.week}${s.home === s.off ? ', at home' : ', on the road'}</small></div>
    <div class="sbt r"><span class="sc">${s.score_def}</span><div><b>${esc(df.nickname)}</b><small>${esc(s.rec_def)}</small><span class="tos" aria-label="${s.to_def} timeouts">${dots(s.to_def)}</span></div>${badge(df)}</div>
  </div>
  <div class="dd"><b>4th &amp; ${s.togo}</b> at the ${spot(s)} · ${leadTxt} · ${esc(o.nickname)} win chance <b>${pct(s.wp)}</b></div>
  <div class="mini2" aria-label="Field position">
    <div class="ez2" style="left:0;background:${esc(o.c1)}"></div><div class="ez2" style="right:0;background:${esc(df.c1)}"></div>${nums}
    ${start != null ? `<div class="drv" style="left:${fx(start)}%;width:${(x - start) * .83333}%"></div>` : ''}
    <div class="los" style="left:${fx(x)}%"></div><div class="fdm" style="left:${fx(fd)}%"></div><div class="ball" style="left:${fx(x)}%"></div>
    <div class="dir">${esc(o.team)} driving →</div>
  </div>
  <div class="facts">
    <div><span>This drive</span><b>${s.drive_plays} plays, ${s.drive_yards} yards</b></div>
    <div><span>Field goal try</span><b>${s.fg_dist} yards${s.hist.fg && s.hist.fg.made != null ? `, ${pct(s.hist.fg.made)} of fourth-down tries from this distance made since ${D.coach_from || 2018}` : s.fg_dist > 60 ? ', longer than almost any kick ever made' : ''}</b></div>
    <div><span>Kicker, ${D.meta.season} so far (includes later games)</span><b>${s.kicker ? `${esc(s.kicker)} ${s.k_made} of ${s.k_att}${s.k_long ? `, long ${s.k_long}` : ''}` : 'No field goal tries yet'}</b></div>
    <div><span>Going for it here</span><b>${goConv ? `converted ${goConv} in similar spots` : 'rarely tried'}</b></div>
    <div><span>${esc(o.team)} offense vs ${esc(df.team)} defense (${D.meta.season} ratings)</span><b>${o.off} vs ${df.def}</b></div>
    <div><span>Stadium</span><b>${s.kind ? (s.kind === 'outdoor' ? 'Outdoors' : s.kind === 'dome' ? 'Dome' : 'Retractable roof') + (s.stadium ? `, ${esc(s.stadium)}` : '') : 'Neutral site'}</b></div>
  </div>
  <div class="choices">${Object.keys(name).filter(k => s.hist[k]).map(k => `<button class="btn" type="button" data-c="${k}">${name[k]}</button>`).join('')}</div>
  <p class="dim sm">Situation ${si + 1} of ${D.coach.length}${done ? ` · you've matched the historically better call ${mine} of ${done} times` : ''}. Win chance is the nflverse model; ratings are ours.</p>`;
  $('#res').innerHTML = '<h3>Make your call</h3><p class="dim">How the same call has gone in similar spots (same yards to go, within a yard beyond 2 yards; field position within 6 yards, win chance within 12 points, the same score situation, and in the 4th quarter within 3 minutes on the clock) shows here.</p>';
  document.querySelectorAll('#sit [data-c]').forEach(b => b.onclick = () => call(b.dataset.c));
}
function call(c) {
  const s = D.coach[si], H = s.hist, keys = Object.keys(name).filter(k => H[k]), mx = Math.max(...keys.map(k => Math.abs(H[k].wpa)), .03);
  // too close to grade when the gap between the top two calls is within the range chance could produce
  const top2 = keys.slice().sort((p, q) => H[q].wpa - H[p].wpa), a_ = H[top2[0]], b_ = H[top2[1]];
  const tooClose = !b_ || a_.wpa - b_.wpa < 1.96 * Math.sqrt((a_.se || 0) ** 2 + (b_.se || 0) ** 2);
  if (!tooClose) { done++; if (c === s.best) mine++; }
  const rows = keys.map(k => { const v = H[k].wpa, w = Math.abs(v) / mx * 50; return `<div class="orow"><b>${name[k]}</b><div class="obar"><span class="zero"></span><i style="left:${v >= 0 ? 50 : 50 - w}%;width:${w}%;background:${v >= 0 ? 'var(--luck)' : 'var(--unl)'}"></i></div><span class="sm">${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(1)} pts</span></div>`; }).join('');
  const extra = H.go && H.go.conv != null ? `Teams that went for it converted ${pct(H.go.conv)} of the time. ` : '';
  const close = tooClose;
  $('#res').innerHTML = `<h3>${close ? 'Too close to grade: history can\'t separate these calls (not scored).' : c === s.best ? 'History agrees with you.' : `History leans ${name[s.best].toLowerCase()}.`}</h3>
  <p class="dim sm">Average change in win chance after each call, in similar spots since ${D.coach_from} (${keys.map(k => `${name[k].toLowerCase()}: ${H[k].n} plays`).join(', ')}).</p>
  <div class="out">${rows}</div><p class="sm" style="margin-top:10px">${extra}The real coach chose to <b>${name[s.called].toLowerCase()}</b>: ${esc(s.desc.replace(/^\(\d+:\d+\)\s*/, ''))} Win chance ${Math.abs(s.result_wpa) < .005 ? 'barely changed.' : `${s.result_wpa >= 0 ? 'rose' : 'fell'} ${Math.abs(s.result_wpa * 100).toFixed(1)} points.`}</p>
  <p class="dim sm">Coaches choose when to go, so the "go" numbers include some well-picked spots. Small differences are close calls.</p>
  <button class="btn go" type="button" id="next">Next situation →</button>`;
  $('#next').onclick = () => { si = (si + 1) % D.coach.length; drawSit(); };
  document.querySelectorAll('#sit [data-c]').forEach(b => { b.disabled = true; b.style.opacity = b.dataset.c === c ? 1 : .45; });
  drawSit2();
}
function drawSit2() { const p = $('#sit > p.dim.sm'); if (p) p.textContent = `Situation ${si + 1} of ${D.coach.length} · you've matched the historically better call ${mine} of ${done} times. Win chance is the nflverse model; ratings are ours.`; }

// ---------- playoff race
let conf = 'AFC'; const picks = {};
const remaining = D.games.map((g, i) => ({ i, wk: g[0], h: g[1], a: g[2], p: g[5] })).filter((g, i) => D.games[i][3] == null);
// same random numbers on every run, so changing one pick changes only what that pick changes
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// order teams tied on wins: head-to-head among them, then division record (division ties) or conference
// record, then a coin flip; a wild-card tie of 3+ uses head-to-head only if one team swept the rest
function rankTied(g, s, sameDiv) {
  const out = [], rest = g.slice();
  while (rest.length > 1) {
    const h2h = t => { let w = 0, n = 0; for (const o of rest) if (o !== t) { w += s[t].h[o] || 0; n += (s[t].h[o] || 0) + (s[o].h[t] || 0); } return n ? w / n : .5; };
    const sweep = t => rest.every(o => o === t || ((s[t].h[o] || 0) > 0 && !(s[o].h[t] || 0)));
    const key = t => sameDiv || rest.length === 2 ? [h2h(t), sameDiv ? s[t].dw : s[t].cw, s[t].cw, s[t].r] : [sweep(t) ? 1 : 0, s[t].cw, 0, s[t].r];
    const cmp = (x, y) => { const a = key(x), b = key(y); for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return b[i] - a[i]; return 0; };
    rest.sort(cmp); out.push(rest.shift());
  }
  return out.concat(rest);
}
function order(ts, s, sameDiv) { const ws = [...new Set(ts.map(t => s[t].w))].sort((a, b) => b - a); return ws.flatMap(w => rankTied(ts.filter(t => s[t].w === w), s, sameDiv)); }
function sim(games, pk, n) {
  const R_ = rng(20261212);
  const base = Object.fromEntries(D.teams.map(t => [t.team, { w: 0, dw: 0, cw: 0, h: {} }]));
  const sameDiv = (a, b) => T[a].division === T[b].division, sameConf = (a, b) => T[a].conf === T[b].conf;
  const add = (o, w, l, half) => { const v = half ? .5 : 1; o[w].w += v; o[w].h[l] = (o[w].h[l] || 0) + v; if (sameDiv(w, l)) o[w].dw += v; if (sameConf(w, l)) o[w].cw += v; };
  for (const g of games) if (g[3] != null) { if (g[3] > g[4]) add(base, g[1], g[2]); else if (g[4] > g[3]) add(base, g[2], g[1]); else { add(base, g[1], g[2], 1); add(base, g[2], g[1], 1); } }
  const out = Object.fromEntries(D.teams.map(t => [t.team, { po: 0, div: 0, wins: 0 }]));
  for (let k = 0; k < n; k++) {
    const s = {}; for (const t in base) s[t] = { ...base[t], h: { ...base[t].h }, r: R_() };
    for (const g of remaining) { const u = R_(), hw = pk[g.i] ? pk[g.i] === g.h : u < g.p; hw ? add(s, g.h, g.a) : add(s, g.a, g.h); }
    for (const cf of ['AFC', 'NFC']) {
      const ts = D.teams.filter(t => t.conf === cf).map(t => t.team), winners = [], divOrder = {};
      for (const dv of divs.filter(d => d.startsWith(cf))) {
        const o = order(ts.filter(t => T[t].division === dv), s, true);
        o.forEach((t, i) => divOrder[t] = i); winners.push(o[0]); out[o[0]].div++;
      }
      const wc = [];
      while (wc.length < 3) {
        const cand = ts.filter(t => !winners.includes(t) && !wc.includes(t)), best = Math.max(...cand.map(t => s[t].w));
        const per = {}; for (const t of cand.filter(t => s[t].w === best)) { const dv = T[t].division; if (!(dv in per) || divOrder[t] < divOrder[per[dv]]) per[dv] = t; }
        wc.push(rankTied(Object.values(per), s, false)[0]);
      }
      for (const t of [...winners, ...wc]) out[t].po++;
    }
    for (const t in s) out[t].wins += s[t].w;
  }
  for (const t in out) { out[t].po /= n; out[t].div /= n; out[t].wins /= n; }
  return out;
}
function drawRace() {
  const r = sim(D.games, picks, 2000), ts = D.teams.filter(t => t.conf === conf).sort((a, b) => r[b.team].po - r[a.team].po || r[b.team].wins - r[a.team].wins);
  $('#odds').innerHTML = ts.map(t => `<tr${t.team === fav ? ' style="background:color-mix(in srgb,var(--accent) 16%,transparent)"' : ''}><td style="white-space:nowrap">${badge(t, 28)} ${esc(t.nickname)}</td><td class="n">${t.w}-${t.l}${t.tie ? '-' + t.tie : ''}</td><td class="n">${r[t.team].wins.toFixed(1)}</td><td class="n"><span class="pb" style="width:${r[t.team].po * 60}px;background:var(--accent)"></span>${r[t.team].po > .995 ? '>99%' : r[t.team].po < .005 ? '<1%' : pct(r[t.team].po)}</td><td class="n">${r[t.team].div > .995 ? '>99%' : r[t.team].div < .005 ? '<1%' : pct(r[t.team].div)}</td></tr>`).join('');
}
function drawPicks() {
  const gs = remaining.filter(g => T[g.h].conf === conf || T[g.a].conf === conf), wks = [...new Set(gs.map(g => g.wk))];
  $('#picks').innerHTML = wks.map(w => `<div class="wk"><h3>Week ${w}</h3>${gs.filter(g => g.wk === w).map(g => `<div class="pick"><button type="button" data-g="${g.i}" data-w="${g.a}" aria-pressed="${picks[g.i] === g.a}">${esc(T[g.a].nickname)}</button><span class="p">at · ${pct(1 - g.p)} / ${pct(g.p)}</span><button type="button" data-g="${g.i}" data-w="${g.h}" aria-pressed="${picks[g.i] === g.h}">${esc(T[g.h].nickname)}</button></div>`).join('')}</div>`).join('');
}
if (picksEl) picksEl.addEventListener('click', e => { const b = e.target.closest('button[data-g]'); if (!b) return; const i = +b.dataset.g; picks[i] = picks[i] === b.dataset.w ? undefined : b.dataset.w; if (!picks[i]) delete picks[i]; drawPicks(); drawRace(); });
function setConf(c) { conf = c; $('#cA').setAttribute('aria-pressed', c === 'AFC'); $('#cN').setAttribute('aria-pressed', c === 'NFC'); drawPicks(); drawRace(); }
if (picksEl) { $('#cA').onclick = () => setConf('AFC'); $('#cN').onclick = () => setConf('NFC'); }
if (picksEl) $('#reset').onclick = () => { for (const k in picks) delete picks[k]; drawPicks(); drawRace(); };

// team filter on league-wide tables (Players): All = top rows, a team = all its players with league ranks
document.querySelectorAll('select.teampick').forEach(sel_ => {
  const apply = () => { const v = sel_.value;
    document.querySelectorAll(sel_.dataset.for).forEach(tb => { const n = +tb.dataset.n || 12; let k = 0;
      tb.querySelectorAll('tbody tr').forEach((tr, i) => { const show = v ? tr.dataset.team === v : i < n; tr.hidden = !show; k += show; tr.classList.toggle('me', !v && tr.dataset.team === fav); });
      const note = tb.closest('.tablewrap').nextElementSibling;
      if (note && note.classList.contains('lbnote')) note.textContent = v ? (k ? `${k} ${T[v].nickname} player${k === 1 ? '' : 's'} with enough plays to rank; rank is league-wide.` : `No ${T[v].nickname} players with enough plays to rank yet.`) : `Top ${n} of ${tb.querySelectorAll('tbody tr').length} with enough plays to rank.`; });
  };
  if (T[fav]) sel_.value = fav;
  sel_.addEventListener('change', apply); apply();
});
{ const cur = document.querySelector('nav.links a[aria-current]'); if (cur && cur.offsetLeft > innerWidth * .6) cur.parentNode.scrollLeft = cur.offsetLeft - 16; }
if (pitch) showCard(sel);
if (mEl) drawMatch();
if (sitEl && D.coach.length) drawSit();
if (picksEl) setConf(T[fav] ? T[fav].conf : 'AFC');
theme();
})();
