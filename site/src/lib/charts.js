// Server-rendered SVG charts. Every chart: a title outside (in the page), plain-English axis labels with
// units, direct labels, recessive grid, a hover tooltip via data-tip (client.js), and a table view.
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r1 = n => Math.round(n * 10) / 10;

function scale(d0, d1, r0, r1_) { return v => r0 + (v - d0) / (d1 - d0 || 1) * (r1_ - r0); }
function ticks(lo, hi, n = 5) {
  const span = hi - lo, step0 = span / n, mag = 10 ** Math.floor(Math.log10(step0)), err = step0 / mag;
  const step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

// Bar charts are HTML rows (not SVG) so they reflow on a phone: label above the bar under 640px.
const pctOf = (x0, x1) => v => Math.max(0, Math.min(100, (v - x0) / (x1 - x0 || 1) * 100));
function tickRow(tk, X, f) {
  return `<div class="hbr hbx" aria-hidden="true"><span class="hbl"></span><span class="hbt">${tk.map(t => `<b style="left:${X(t).toFixed(2)}%">${esc(f(t))}</b>`).join('')}</span></div>`;
}

// Diverging horizontal bars: rows [{label, value, tip, note, team}], positive = orange, negative = blue.
export function divBars(rows, { xLabel, fmt = v => (v > 0 ? '+' : '') + v.toFixed(1), posLabel, negLabel, href } = {}) {
  const max = Math.max(1, ...rows.map(r => Math.abs(r.value))) * 1.05, X = pctOf(-max, max), z = X(0);
  let s = `<div class="hb div" role="img" aria-label="${esc(xLabel)}">`;
  if (posLabel || negLabel) s += `<div class="hbr hbh" aria-hidden="true"><span class="hbl"></span><span class="hbt"><b class="neg" style="right:${(100 - z).toFixed(2)}%">← ${esc(negLabel || '')}</b><b class="pos" style="left:${z.toFixed(2)}%">${esc(posLabel || '')} →</b></span></div>`;
  for (const r of rows) {
    const a = X(Math.min(0, r.value)), w = Math.abs(X(r.value) - z), lab = href ? `<a href="${href(r)}">${esc(r.label)}</a>` : esc(r.label);
    s += `<div class="hbr hov" data-tip="${esc(r.tip || '')}"${r.team ? ` data-team="${esc(r.team)}"` : ''}><span class="hbl">${lab}</span><span class="hbt zero" style="--z:${z.toFixed(2)}%"><i class="${r.value >= 0 ? 'pos' : 'neg'}" style="left:${a.toFixed(2)}%;width:${Math.max(.4, w).toFixed(2)}%"></i><em style="left:calc(${(r.value >= 0 ? X(r.value) : z).toFixed(2)}% + 6px)">${esc(fmt(r.value))}${r.note ? ` <small>${esc(r.note)}</small>` : ''}</em></span></div>`;
  }
  return s + tickRow(ticks(-max, max, 6), X, t => `${t > 0 ? '+' : ''}${t}`) + `<p class="hbcap">${esc(xLabel)}</p></div>`;
}

// Simple horizontal bars: rows [{label, value, tip, cls, team}]
export function bars(rows, { xLabel, fmt = v => v.toFixed(2), max: mx, min: mn } = {}) {
  const lo = Math.min(0, mn ?? Math.min(...rows.map(r => r.value))), hi = mx ?? Math.max(...rows.map(r => r.value)) * 1.08;
  const X = pctOf(lo, hi), z = X(0);
  let s = `<div class="hb" role="img" aria-label="${esc(xLabel)}">`;
  for (const r of rows) {
    const a = X(Math.min(0, r.value)), w = Math.abs(X(r.value) - z);
    s += `<div class="hbr hov" data-tip="${esc(r.tip || '')}"${r.team ? ` data-team="${esc(r.team)}"` : ''}><span class="hbl">${esc(r.label)}</span><span class="hbt${lo < 0 ? ' zero' : ''}" style="--z:${z.toFixed(2)}%"><i class="${r.cls || (r.value >= 0 ? 'pos' : 'neg')}" style="left:${a.toFixed(2)}%;width:${Math.max(.4, w).toFixed(2)}%"></i><em style="left:calc(${X(Math.max(0, r.value)).toFixed(2)}% + 6px)">${esc(fmt(r.value))}</em></span></div>`;
  }
  return s + tickRow(ticks(lo, hi, 5), X, t => `${t}`) + `<p class="hbcap">${esc(xLabel)}</p></div>`;
}

// Line chart over seasons with shaded, named era bands. series [{name, cls, points:[[x,y]]}]
export function lines(series, { yLabel, xLabel = 'Season', eras = [], fmt = v => v, yMin, yMax, width = 720, height = 300, ref } = {}) {
  const one = series.length === 1, left = 64, right = one ? 24 : 150, top = 48, bottom = 44;   // one series: its name is the chart title, no end label
  const xs = series.flatMap(s => s.points.map(p => p[0])), ys = series.flatMap(s => s.points.map(p => p[1])).filter(v => v != null);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const lo = yMin ?? Math.min(...ys), hi = yMax ?? Math.max(...ys);
  const x = scale(x0, x1, left, width - right), y = scale(lo, hi, height - bottom, top);
  let s = `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(yLabel)}">`;
  eras.forEach((e, i) => {
    const a = Math.max(e.from, x0) - 0.5, b = Math.min(e.to, x1) + 0.5;
    if (b <= a) return;
    s += `<rect class="era${i % 2}" x="${x(a)}" y="${top - 22}" width="${x(b) - x(a)}" height="${height - bottom - top + 22}"/>`;
    s += `<text class="eralab" x="${(x(a) + x(b)) / 2}" y="${x(b) - x(a) < 50 ? top - 27 : top - 8}" text-anchor="middle">${esc(e.name)}</text>`;
  });
  for (const t of ticks(lo, hi, 5)) s += `<line class="grid" x1="${left}" x2="${width - right}" y1="${y(t)}" y2="${y(t)}"/><text class="tick" x="${left - 6}" y="${y(t) + 4}" text-anchor="end">${esc(fmt(t))}</text>`;
  for (const t of ticks(x0, x1, 7)) s += `<text class="tick" x="${x(t)}" y="${height - bottom + 16}" text-anchor="middle">${t}</text>`;
  if (ref != null) s += `<line class="ref" x1="${left}" x2="${width - right}" y1="${y(ref)}" y2="${y(ref)}"/>`;
  series.forEach(se => {
    const pts = se.points.filter(p => p[1] != null);
    s += `<path class="line ${se.cls}" d="${pts.map((p, i) => (i ? 'L' : 'M') + r1(x(p[0])) + ',' + r1(y(p[1]))).join('')}"/>`;
    for (const p of pts) s += `<circle class="dot ${se.cls} hov" cx="${r1(x(p[0]))}" cy="${r1(y(p[1]))}" r="3.2" data-tip="${esc(`${se.name}, ${p[0]}: ${fmt(p[1])}`)}"/>`;
    const last = pts[pts.length - 1];
    if (!one) s += `<text class="endlab ${se.cls}" x="${x(last[0]) + 8}" y="${y(last[1]) + 4}">${esc(se.name)}</text>`;
  });
  s += `<text class="axlab" x="4" y="${top - 28}" text-anchor="start">${esc(yLabel)}</text>`;
  s += `<text class="axlab" x="${(left + width - right) / 2}" y="${height - 2}" text-anchor="middle">${esc(xLabel)}</text></svg>`;
  return s;
}

// Scatter: points [{x,y,label,tip,cls,show}]
export function scatter(points, { xLabel, yLabel, fmtX = v => v, fmtY = v => v, width = 720, height = 420, ref0 = true, xMin, xMax } = {}) {
  const left = 60, right = 30, top = 20, bottom = 48;
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const xlo = xMin ?? Math.min(0, ...xs), xhi = xMax ?? Math.max(...xs) * 1.05;
  const ylo = Math.min(...ys), yhi = Math.max(...ys), pad = (yhi - ylo) * 0.08;
  const x = scale(xlo, xhi, left, width - right), y = scale(ylo - pad, yhi + pad, height - bottom, top);
  let s = `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(yLabel)} by ${esc(xLabel)}">`;
  for (const t of ticks(ylo - pad, yhi + pad, 6)) s += `<line class="grid" x1="${left}" x2="${width - right}" y1="${y(t)}" y2="${y(t)}"/><text class="tick" x="${left - 6}" y="${y(t) + 4}" text-anchor="end">${esc(fmtY(t))}</text>`;
  for (const t of ticks(xlo, xhi, 6)) s += `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="${top}" y2="${height - bottom}"/><text class="tick" x="${x(t)}" y="${height - bottom + 16}" text-anchor="middle">${esc(fmtX(t))}</text>`;
  if (ref0) s += `<line class="axis" x1="${left}" x2="${width - right}" y1="${y(0)}" y2="${y(0)}"/>`;
  for (const p of points) {
    s += `<circle class="pt ${p.cls || ''} hov" cx="${r1(x(p.x))}" cy="${r1(y(p.y))}" r="6" data-tip="${esc(p.tip || p.label)}"/>`;
    if (p.show) s += `<text class="ptlab" x="${r1(x(p.x)) + (p.x > (xlo + xhi) * 0.7 ? -9 : 9)}" y="${r1(y(p.y)) - 8}" text-anchor="${p.x > (xlo + xhi) * 0.7 ? 'end' : 'start'}">${esc(p.label)}</text>`;
  }
  s += `<text class="axlab" x="${(left + width - right) / 2}" y="${height - 6}" text-anchor="middle">${esc(xLabel)}</text>`;
  s += `<text class="axlab" transform="translate(14 ${(top + height - bottom) / 2}) rotate(-90)" text-anchor="middle">${esc(yLabel)}</text></svg>`;
  return s;
}

// Calibration: predicted vs actual, with the diagonal. sets [{name, cls, bins:[{predicted, actual, games}]}]
export function calibration(sets, { width = 460, height = 400 } = {}) {
  const left = 54, right = 20, top = 16, bottom = 50;
  const x = scale(0, 1, left, width - right), y = scale(0, 1, height - bottom, top);
  let s = `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Predicted against actual win rate">`;
  for (const t of [0, .2, .4, .6, .8, 1]) s += `<line class="grid" x1="${left}" x2="${width - right}" y1="${y(t)}" y2="${y(t)}"/><line class="grid" x1="${x(t)}" x2="${x(t)}" y1="${top}" y2="${height - bottom}"/><text class="tick" x="${left - 6}" y="${y(t) + 4}" text-anchor="end">${t * 100}%</text><text class="tick" x="${x(t)}" y="${height - bottom + 16}" text-anchor="middle">${t * 100}%</text>`;
  s += `<line class="ref" x1="${x(0)}" y1="${y(0)}" x2="${x(1)}" y2="${y(1)}"/><text class="dimt sm" x="${x(0.62)}" y="${y(0.55)}" transform="rotate(-38 ${x(0.62)} ${y(0.55)})">perfectly calibrated</text>`;
  sets.forEach(se => {
    const b = se.bins.filter(v => v.games >= 20);
    s += `<path class="line ${se.cls}" d="${b.map((v, i) => (i ? 'L' : 'M') + r1(x(v.predicted)) + ',' + r1(y(v.actual))).join('')}"/>`;
    for (const v of b) s += `<circle class="dot ${se.cls} hov" cx="${r1(x(v.predicted))}" cy="${r1(y(v.actual))}" r="4" data-tip="${esc(`${se.name}: said ${Math.round(v.predicted * 100)}%, home team won ${Math.round(v.actual * 100)}% of ${v.games.toLocaleString('en-US')} games`)}"/>`;
  });
  s += `<text class="axlab" x="${(left + width - right) / 2}" y="${height - 8}" text-anchor="middle">Predicted chance the home team wins</text>`;
  s += `<text class="axlab" transform="translate(14 ${(top + height - bottom) / 2}) rotate(-90)" text-anchor="middle">How often it actually won</text></svg>`;
  return s;
}

// Win-probability chart drawn in the browser (client.js) from wp.json; this is the empty frame.
export function table(head, rows, { cls = '' } = {}) {
  return `<div class="tablewrap"><table class="${cls}"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function viewData(head, rows) {
  return `<details class="viewdata"><summary>View the data</summary>${table(head, rows.map(r => r.map(esc)))}</details>`;
}
export { esc };
