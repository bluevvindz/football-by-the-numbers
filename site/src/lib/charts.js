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

// Diverging horizontal bars: rows [{label, value, tip, note}], positive = orange, negative = blue.
export function divBars(rows, { xLabel, fmt = v => (v > 0 ? '+' : '') + v.toFixed(1), posLabel, negLabel, width = 720, rowH = 26, href } = {}) {
  const left = 118, right = 150, top = 30, h = top + rows.length * rowH + 40;
  const max = Math.max(1, ...rows.map(r => Math.abs(r.value))) * 1.05;
  const x = scale(-max, max, left, width - right);
  let s = `<svg class="chart" viewBox="0 0 ${width} ${h}" role="img" aria-label="${esc(xLabel)}">`;
  for (const t of ticks(-max, max, 6)) s += `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="${top - 6}" y2="${h - 34}"/><text class="tick" x="${x(t)}" y="${h - 18}" text-anchor="middle">${t > 0 ? '+' : ''}${t}</text>`;
  if (negLabel) s += `<text class="lab neg" x="${x(0) - 8}" y="${top - 12}" text-anchor="end">← ${esc(negLabel)}</text>`;
  if (posLabel) s += `<text class="lab pos" x="${x(0) + 8}" y="${top - 12}">${esc(posLabel)} →</text>`;
  rows.forEach((r, i) => {
    const y = top + i * rowH, x0 = x(Math.min(0, r.value)), w = Math.abs(x(r.value) - x(0));
    const label = href ? `<a href="${href(r)}"><text class="rowlab" x="${left - 10}" y="${y + rowH / 2 + 4}" text-anchor="end">${esc(r.label)}</text></a>` : `<text class="rowlab" x="${left - 10}" y="${y + rowH / 2 + 4}" text-anchor="end">${esc(r.label)}</text>`;
    s += `<g class="hov" data-tip="${esc(r.tip || '')}">${label}<rect class="${r.value >= 0 ? 'pos' : 'neg'}" x="${x0}" y="${y + 4}" width="${Math.max(1, w)}" height="${rowH - 8}" rx="3"/>`;
    s += `<text class="val" x="${r.value >= 0 ? x(r.value) + 6 : x(0) + 6}" y="${y + rowH / 2 + 4}">${esc(fmt(r.value))}${r.note ? `<tspan class="dimt"> ${esc(r.note)}</tspan>` : ''}</text></g>`;
  });
  s += `<line class="axis" x1="${x(0)}" x2="${x(0)}" y1="${top - 6}" y2="${h - 34}"/><text class="axlab" x="${(left + width - right) / 2}" y="${h - 2}" text-anchor="middle">${esc(xLabel)}</text></svg>`;
  return s;
}

// Simple horizontal bars, all positive: rows [{label, value, tip, cls}]
export function bars(rows, { xLabel, fmt = v => v.toFixed(2), width = 720, rowH = 28, left = 260, max: mx, min: mn } = {}) {
  const right = 70, top = 10, h = top + rows.length * rowH + 40;
  const lo = Math.min(0, mn ?? Math.min(...rows.map(r => r.value))), hi = mx ?? Math.max(...rows.map(r => r.value)) * 1.08;
  const x = scale(lo, hi, left, width - right);
  let s = `<svg class="chart" viewBox="0 0 ${width} ${h}" role="img" aria-label="${esc(xLabel)}">`;
  for (const t of ticks(lo, hi, 5)) s += `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="${top}" y2="${h - 34}"/><text class="tick" x="${x(t)}" y="${h - 18}" text-anchor="middle">${t}</text>`;
  rows.forEach((r, i) => {
    const y = top + i * rowH, x0 = x(Math.min(0, r.value)), w = Math.abs(x(r.value) - x(0));
    s += `<g class="hov" data-tip="${esc(r.tip || '')}"><text class="rowlab" x="${left - 10}" y="${y + rowH / 2 + 4}" text-anchor="end">${esc(r.label)}</text>`;
    s += `<rect class="${r.cls || (r.value >= 0 ? 'pos' : 'neg')}" x="${x0}" y="${y + 5}" width="${Math.max(1, w)}" height="${rowH - 10}" rx="3"/>`;
    s += `<text class="val" x="${x(Math.max(0, r.value)) + 6}" y="${y + rowH / 2 + 4}">${esc(fmt(r.value))}</text></g>`;
  });
  s += `<line class="axis" x1="${x(0)}" x2="${x(0)}" y1="${top}" y2="${h - 34}"/><text class="axlab" x="${(left + width - right) / 2}" y="${h - 2}" text-anchor="middle">${esc(xLabel)}</text></svg>`;
  return s;
}

// Line chart over seasons with shaded, named era bands. series [{name, cls, points:[[x,y]]}]
export function lines(series, { yLabel, xLabel = 'Season', eras = [], fmt = v => v, yMin, yMax, width = 720, height = 300, ref } = {}) {
  const left = 56, right = 120, top = 34, bottom = 40;
  const xs = series.flatMap(s => s.points.map(p => p[0])), ys = series.flatMap(s => s.points.map(p => p[1])).filter(v => v != null);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const lo = yMin ?? Math.min(...ys), hi = yMax ?? Math.max(...ys);
  const x = scale(x0, x1, left, width - right), y = scale(lo, hi, height - bottom, top);
  let s = `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(yLabel)}">`;
  eras.forEach((e, i) => {
    const a = Math.max(e.from, x0) - 0.5, b = Math.min(e.to, x1) + 0.5;
    if (b <= a) return;
    s += `<rect class="era${i % 2}" x="${x(a)}" y="${top - 22}" width="${x(b) - x(a)}" height="${height - bottom - top + 22}"/>`;
    s += `<text class="eralab" x="${(x(a) + x(b)) / 2}" y="${top - 8}" text-anchor="middle">${esc(e.name)}</text>`;
  });
  for (const t of ticks(lo, hi, 5)) s += `<line class="grid" x1="${left}" x2="${width - right}" y1="${y(t)}" y2="${y(t)}"/><text class="tick" x="${left - 6}" y="${y(t) + 4}" text-anchor="end">${esc(fmt(t))}</text>`;
  for (const t of ticks(x0, x1, 7)) s += `<text class="tick" x="${x(t)}" y="${height - bottom + 16}" text-anchor="middle">${t}</text>`;
  if (ref != null) s += `<line class="ref" x1="${left}" x2="${width - right}" y1="${y(ref)}" y2="${y(ref)}"/>`;
  series.forEach(se => {
    const pts = se.points.filter(p => p[1] != null);
    s += `<path class="line ${se.cls}" d="${pts.map((p, i) => (i ? 'L' : 'M') + r1(x(p[0])) + ',' + r1(y(p[1]))).join('')}"/>`;
    for (const p of pts) s += `<circle class="dot ${se.cls} hov" cx="${r1(x(p[0]))}" cy="${r1(y(p[1]))}" r="3.2" data-tip="${esc(`${se.name}, ${p[0]}: ${fmt(p[1])}`)}"/>`;
    const last = pts[pts.length - 1];
    s += `<text class="endlab ${se.cls}" x="${x(last[0]) + 8}" y="${y(last[1]) + 4}">${esc(se.name)}</text>`;
  });
  s += `<text class="axlab" x="${left}" y="${top - 24}" text-anchor="start" transform="translate(0,0)">${esc(yLabel)}</text>`;
  s += `<text class="axlab" x="${(left + width - right) / 2}" y="${height - 4}" text-anchor="middle">${esc(xLabel)}</text></svg>`;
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
