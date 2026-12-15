// Browser code: tooltips, the matchup picker, and per-game win-probability charts. No dependencies.
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---- tooltips: anything with data-tip
  const tip = $('#tip');
  function showTip(el, x, y) {
    const t = el.getAttribute('data-tip');
    if (!t) return;
    tip.textContent = t; tip.style.display = 'block';
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, x + 14)) + 'px';
    tip.style.top = (y + h + 24 > window.innerHeight ? y - h - 12 : y + 16) + 'px';
  }
  document.addEventListener('pointermove', e => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (el) showTip(el, e.clientX, e.clientY); else tip.style.display = 'none';
  });
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (el && e.pointerType !== 'mouse') showTip(el, e.clientX, e.clientY);
  });
  window.addEventListener('scroll', () => { tip.style.display = 'none'; }, { passive: true });

  // ---- matchup picker: same formula as fbn/model.py prob()
  const box = $('#matchup[data-model]');
  if (box) {
    const M = JSON.parse(box.getAttribute('data-model'));
    const names = {};
    for (const o of $('#mh').options) names[o.value] = o.textContent;
    let neutral = false;
    const prob = (h, a) => {
      const dr = M.elo[h] + (neutral ? 0 : M.hfa_elo) - M.elo[a];
      const pe = 1 / (1 + Math.pow(10, -dr / 400));
      const c = M.coef;
      // a hypothetical game on equal rest; scheduled games on the schedule page also count rest
      const z = (neutral ? 0 : c.home) + c.logit_elo * Math.log(pe / (1 - pe)) + c.epa_diff * (M.epa[h] - M.epa[a]);
      return 1 / (1 + Math.exp(-z));
    };
    const pct = p => Math.round(p * 100) + '%';
    function draw() {
      const h = $('#mh').value, a = $('#ma').value;
      const bars = $('#mbars');
      if (h === a) { $('#mtext').textContent = 'Pick two different teams.'; if (bars) bars.hidden = true; return; }
      if (bars) bars.hidden = false;
      const p = prob(h, a);
      $('#mhp').textContent = `${h} ${pct(p)}`; $('#map').textContent = `${pct(1 - p)} ${a}`;
      $('#mhb').style.width = p * 100 + '%'; $('#mab').style.width = (1 - p) * 100 + '%';
      const fav = p >= 0.5 ? h : a, fp = Math.max(p, 1 - p);
      const odds = fp >= 0.5 ? `about ${Math.round(fp * 10)} times in 10` : '';
      $('#mtext').textContent = Math.abs(p - 0.5) < 0.03
        ? `A coin flip: ${names[h]} vs ${names[a]}${neutral ? ' on a neutral field' : ''}.`
        : `${names[fav]} win ${odds} ${neutral ? 'on a neutral field' : fav === h ? 'at home' : 'on the road'}. The other side still wins ${pct(1 - fp)} of the time.`;
    }
    $('#mh').addEventListener('change', draw); $('#ma').addEventListener('change', draw);
    const vb = (n) => { neutral = n; $('#venueHome').setAttribute('aria-pressed', String(!n)); $('#venueNeutral').setAttribute('aria-pressed', String(n)); draw(); };
    $('#venueHome').addEventListener('click', () => vb(false)); $('#venueNeutral').addEventListener('click', () => vb(true));
    draw();
  }

  // ---- "where it turned": win-probability line from /data/wp.json
  const wpBox = $('#wp');
  if (wpBox) {
    let data = null;
    const me = wpBox.getAttribute('data-team');
    async function load() { if (!data) data = await (await fetch('/data/wp.json')).json(); return data; }
    function chart(g, home, away) {
      const W = 720, H = 260, L = 44, R = 70, T = 18, B = 34;
      const end = Math.max(3600, g.wp[g.wp.length - 1][0]);
      const x = t => L + t / end * (W - L - R), y = p => T + (1 - p) * (H - T - B);
      const meHome = me === home, mp = p => (meHome ? p : 1 - p);
      let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Win chance during the game">`;
      for (const p of [0, 0.25, 0.5, 0.75, 1]) s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(p)}" y2="${y(p)}"/><text class="tick" x="${L - 6}" y="${y(p) + 4}" text-anchor="end">${p * 100}%</text>`;
      ['Q1', 'Q2', 'Q3', 'Q4'].forEach((q, i) => { s += `<text class="eralab" x="${x(i * 900 + 450)}" y="${H - B + 16}" text-anchor="middle">${q}</text>`; if (i) s += `<line class="grid" x1="${x(i * 900)}" x2="${x(i * 900)}" y1="${T}" y2="${H - B}"/>`; });
      if (end > 3600) s += `<text class="eralab" x="${x((3600 + end) / 2)}" y="${H - B + 16}" text-anchor="middle">OT</text><line class="grid" x1="${x(3600)}" x2="${x(3600)}" y1="${T}" y2="${H - B}"/>`;
      s += `<line class="ref" x1="${L}" x2="${W - R}" y1="${y(0.5)}" y2="${y(0.5)}"/>`;
      s += `<path class="line a" d="${g.wp.map((v, i) => (i ? 'L' : 'M') + x(v[0]).toFixed(1) + ',' + y(mp(v[1])).toFixed(1)).join('')}"/>`;
      g.key.forEach((k, i) => {
        const near = [k.el, k.wp];   // exact game time and win chance of the play, from the pipeline
        s += `<circle class="pt b hov" cx="${x(near[0]).toFixed(1)}" cy="${y(mp(near[1])).toFixed(1)}" r="7" data-tip="${esc(`Play ${i + 1}: ${k.play}`)}"/><text class="ptlab" x="${x(near[0]).toFixed(1)}" y="${(y(mp(near[1])) + 4).toFixed(1)}" text-anchor="middle" style="fill:#fff;font-weight:700;font-size:10px;pointer-events:none">${i + 1}</text>`;
      });
      const lastP = mp(g.wp[g.wp.length - 1][1]);
      s += `<text class="endlab a" x="${W - R + 6}" y="${y(lastP) + 4}">${esc(me)}</text>`;
      s += `<text class="axlab" x="${L}" y="${T - 6}">${esc(me)} chance to win</text></svg>`;
      return s;
    }
    document.addEventListener('click', async e => {
      const b = e.target.closest('.wpbtn');
      if (!b) return;
      const id = b.dataset.game, home = b.dataset.home, away = b.dataset.away;
      wpBox.hidden = false; wpBox.innerHTML = '<p class="dim">Loading…</p>';
      document.querySelectorAll('tr.wprow').forEach(r => r.remove());
      const row = document.createElement('tr'); row.className = 'wprow';
      const td = document.createElement('td'); td.colSpan = 5; row.append(td); b.closest('tr').after(row); td.append(wpBox);
      try {
        const g = (await load())[id];
        if (!g) { wpBox.innerHTML = '<p class="dim">No play-by-play for this game yet.</p>'; return; }
        const peak = Math.max(...g.wp.map(v => (me === home ? v[1] : 1 - v[1]))), low = Math.min(...g.wp.map(v => (me === home ? v[1] : 1 - v[1])));
        wpBox.innerHTML = `<h3>Where it turned: ${esc(away)} at ${esc(home)}</h3>
<p class="dim sm">${esc(me)}'s chance to win at each moment, from the nflverse win-probability model. Their high was ${Math.round(peak * 100)}%, their low ${Math.round(low * 100)}%. Numbered dots are the three plays that moved it most; tap or hover for the play.</p><div class="chartwrap">${chart(g, home, away)}</div>
<ol class="sm">${g.key.map(k => `<li><b>Q${k.qtr} ${esc(k.clock)}</b>, ${esc(k.team)} ball, ${esc(me)} chance ${(me === home ? k.home_change : -k.home_change) > 0 ? 'up' : 'down'} ${Math.round(Math.abs(k.home_change) * 100)} points: ${esc(k.play.replace(/^\(\d+:\d+\)\s*/, ''))}</li>`).join('')}</ol>`;
      } catch (err) { wpBox.innerHTML = '<p class="dim">Could not load this game.</p>'; }
    });
  }

  // ---- sortable tables
  document.querySelectorAll('table.sortable th').forEach((th, i) => th.addEventListener('click', () => {
    const tb = th.closest('table').tBodies[0], rows = [...tb.rows], asc = th.dataset.dir !== 'asc';
    const v = r => { const t = r.cells[i].textContent.replace(/[−]/g, '-').replace(/[$,%#+]/g, ''); const n = parseFloat(t); return isNaN(n) ? t : n; };
    rows.sort((a, b) => (v(a) > v(b) ? 1 : v(a) < v(b) ? -1 : 0) * (asc ? 1 : -1));
    th.dataset.dir = asc ? 'asc' : 'desc'; rows.forEach(r => tb.append(r));
  }));
})();
