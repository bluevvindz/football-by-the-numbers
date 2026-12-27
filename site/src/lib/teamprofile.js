// The stat sections of a team page. Everything here is written from d.profiles (fbn/profile.py), d.players and
// d.tendencies; sections with no data yet (a team that hasn't played, no charting) are left out.
import { divBars, lines, table, viewData } from './charts.js';
import { fmt, pct, rec, repeatWord, signed, teamIndex } from './site.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nick = (T, t) => (T[t] ? T[t].nickname : t);
const per100 = v => signed(v * 100, 1);
const p1 = v => pct(v, 1);
const n = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

// How each stat is shown and defined. Keys match STATS in fbn/profile.py.
const DEF = {
  off_pass: [per100, 'per 100 plays', 'Expected points added on dropbacks, including sacks and quarterback scrambles.'],
  off_run: [per100, 'per 100 plays', 'Expected points added on designed runs.'],
  off_success: [p1, '', 'Share of plays that improved the expected points: roughly, plays that kept the offense on schedule.'],
  off_big: [p1, '', 'Share of plays that were a pass play of 20 or more yards or a run of 10 or more.'],
  off_third: [p1, '', 'Share of third downs turned into a first down or touchdown on a run or pass.'],
  off_int: [p1, '', 'Interceptions divided by dropbacks. Fewer is better.'],
  def_pass: [per100, 'per 100 plays', "Expected points opponents added on dropbacks. Lower is better, and below zero means opponents' passing lost ground."],
  def_run: [per100, 'per 100 plays', 'Expected points opponents added on designed runs. Lower is better.'],
  def_success: [p1, '', "Share of opponents' plays that improved their expected points. Lower is better."],
  def_big: [p1, '', "Share of opponents' plays that were a pass play of 20 or more yards or a run of 10 or more. Lower is better."],
  def_third: [p1, '', "Share of opponents' third downs converted on a run or pass. Lower is better."],
  def_int: [p1, '', "Interceptions divided by opponents' dropbacks."],
  to_margin: [v => signed(v, 2), 'a game', 'Interceptions and fumbles gained minus lost, on runs and passes. Kick and punt returns are not counted.'],
  fum_rec: [p1, '', "Share of all fumbles on runs and passes in this team's games, by either side, that this team ended up with."],
  close: [p1, '', 'Share of games decided by 8 points or less that they won (a tie counts as half).'],
  early_pass: [p1, '', 'Share of first and second downs with a called pass, in the first three quarters with a win chance between 20% and 80%.'],
  go: [p1, '', 'Share of fourth downs with 3 yards or less to go where they ran a play instead of kicking.'],
  penalties: [v => v.toFixed(1), 'a game', 'Accepted penalties against this team.'],
};
const FTN = [['play_action', 'Play action', 'Share of dropbacks with a play fake.'], ['motion', 'Pre-snap motion', 'Share of plays with a player in motion.'],
  ['screen', 'Screens', 'Share of dropbacks that were a screen pass.'], ['rpo', 'RPOs', 'Share of dropbacks on a run-pass option.'],
  ['blitz', 'Blitz rate on defense', "Share of opponents' dropbacks with at least one charted blitzer."]];

// One stat: a strip with a tick for every team, this one highlighted; opens to the full ranking.
function strip(T, code, { label, values, show, unit = '', def, better, carry }) {
  const mine = values[code];
  if (!mine) return '';
  const list = Object.entries(values), v = list.map(x => x[1][0]), lo = Math.min(...v), hi = Math.max(...v), flip = better < 0;
  const x = a => { const f = (a - lo) / (hi - lo || 1); return ((flip ? 1 - f : f) * 100).toFixed(1); };
  const rank = r => better ? `#${r}` : `${r}${[11, 12, 13].includes(r) ? 'th' : ['th', 'st', 'nd', 'rd'][r % 10] || 'th'}`;
  const eras = carry && Object.entries(carry.by_era);
  return `<details class="strip"><summary><span class="sl">${esc(label)}</span><span class="st" aria-hidden="true">${list.filter(e => e[0] !== code).map(e => `<i style="left:${x(e[1][0])}%"></i>`).join('')}<b style="left:${x(mine[0])}%"></b></span><span class="sv">${esc(show(mine[0]))}</span><span class="srk">${rank(mine[1])}</span></summary>
<div class="sd"><p>${esc(def)}${unit ? ` Shown ${esc(unit)}.` : ''}${carry ? ` First half to second half of a season, this <b>${repeatWord(carry.all)}</b> (${carry.all.toFixed(2)}${eras.length ? `; ${eras.map(([e, r]) => `${esc(e)}: ${r.toFixed(2)}`).join(', ')}` : ''}).` : ''}</p>
<ol>${list.map(([t, [a, r]]) => `<li${t === code ? ' class="me"' : ''}><span>${r}</span> ${esc(nick(T, t))} <em>${esc(show(a))}</em></li>`).join('')}</ol></div></details>`;
}

function players(d, code) {
  const S = d.meta.season, out = [];
  for (const [role, title, what, max] of [['QB', 'Quarterbacks', 'Dropbacks', 2], ['RB', 'Running backs', 'Runs', 3], ['REC', 'Pass catchers', 'Targets', 5]]) {
    const all = d.players.leaders[`${S}_${role}`] || [], mine = all.map((p, i) => ({ ...p, rank: i + 1 })).filter(p => p.team === code).slice(0, max);
    if (mine.length) out.push(`<div><h3>${title}</h3>${table(['Player', what, 'Points added', 'Per play', 'NFL rank'], mine.map(p => [esc(p.name), p.plays, signed(p.epa, 1), signed(p.per_play, 2), `${p.rank} of ${all.length}`]))}</div>`);
  }
  return out.length ? `<h2 id="players">Who adds the points</h2><div class="grid2">${out.join('')}</div>
<p class="dim sm">Expected points added this season, ranked by the total among players with at least 100 dropbacks, 50 designed runs or 25 targets. A play's points go to everyone involved, so a catch counts for both the quarterback and the receiver. <a href="/players/">All players →</a></p>` : '';
}

export function profileSections(d, code, gd) {
  const P = d.profiles, me = P && P.teams[code], T = teamIndex(d), m = d.meta, name = esc(T[code].nickname);
  if (!me) return { toc: '', body: '' };
  const parts = [], toc = [];
  const add = (id, label, html) => { if (html) { toc.push(`<a href="#${id}">${label}</a>`); parts.push(html); } };

  const graded = P.stats.filter(s => (s.group === 'Offense' || s.group === 'Defense') && s.values[code]).map(s => ({ ...s, rank: s.values[code][1] }));
  const best = [...graded].sort((a, b) => a.rank - b.rank).slice(0, 3), worst = [...graded].sort((a, b) => b.rank - a.rank).slice(0, 3);
  const chip = s => `<li><b>#${s.rank}</b> <span>${esc(s.label)} <small>${s.group.toLowerCase()}</small></span></li>`;
  const group = g => P.stats.filter(s => s.group === g).map(s => strip(T, code, { ...s, show: DEF[s.key][0], unit: DEF[s.key][1], def: DEF[s.key][2] })).join('');
  const X = d.tendencies && d.tendencies.current ? d.tendencies : null;
  const charted = X ? FTN.map(([k, label, def]) => {
    const r = X.teams.filter(t => t[k] != null).sort((a, b) => b[k] - a[k]);
    return strip(T, code, { label, def, better: 0, show: p1, values: Object.fromEntries(r.map(t => [t.team, [t[k], 1 + r.filter(o => o[k] > t[k]).length]])) });
  }).join('') : '';
  add('ranks', 'Where they rank', `<h2 id="ranks">Where they rank</h2>
<div class="grid2"><div class="card ranks"><h3>Best ranks</h3><ul>${best.map(chip).join('')}</ul></div><div class="card ranks"><h3>Worst ranks</h3><ul>${worst.map(chip).join('')}</ul></div></div>
<p class="how">Each tick is a team; the big one is the ${name}. Further right is better, and #1 is best. Tap any stat for what it means, how well it carries over, and the whole league's ranking.</p>
<div class="grid2 strips"><div><h3>Offense</h3>${group('Offense')}</div><div><h3>Defense</h3>${group('Defense')}</div>
<div><h3>Turnovers and close games</h3>${group('Bounces')}<p class="dim sm">These count in the standings, but they say little about the games to come: tap one to see how weakly it carries over.</p></div>
<div><h3>Habits</h3>${group('Habits')}${charted}<p class="dim sm">How they like to play: further right means more often, and 1st means the most. Penalties are the exception: further right means fewer, and #1 has the fewest.${charted ? ' Play action, motion, screens, RPOs and blitzes: FTN Data via nflverse, CC BY-SA 4.0.' : ''}</p></div></div>
<p class="dim sm">Carry-over compares every team's first and second half of a season, ${P.carry_from} to ${P.carry_to}, against that season's league average: 1 means the first half perfectly predicts the second, 0 means it says nothing. 2020 counts in the overall number but is not shown as an era. <a href="/lucky/">Lucky or good?</a> averages whole games instead of pooling plays, so its numbers can differ slightly.</p>`);

  const byId = Object.fromEntries(d.games.map(g => [g.game_id, g]));
  const gs = me.games.map(([id, net]) => {
    const g = byId[id]; if (!g) return null;
    const home = g.home === code, us = home ? g.home_score : g.away_score, them = home ? g.away_score : g.home_score;
    return { net, us, them, res: us > them ? 'W' : us < them ? 'L' : 'T', label: `Week ${g.week} ${g.neutral || home ? 'vs' : 'at'} ${nick(T, home ? g.away : g.home)}` };
  }).filter(Boolean);
  const stole = gs.filter(g => g.res === 'W' && g.net < 0).length, gave = gs.filter(g => g.res === 'L' && g.net > 0).length;
  add('outplayed', 'Game by game', gs.length ? `<h2 id="outplayed">Did the more efficient team win?</h2>
<p>The team that gained more expected points per play has won ${pct(P.efficient_wins.share)} of games since ${P.carry_from}. This season the ${name} won ${n(stole, 'game')} where the other team was more efficient, and lost ${n(gave, 'game')} where they were.</p>
${divBars(gs.map(g => ({ label: g.label, value: g.net * 100, note: `${g.res} ${g.us}-${g.them}`, tip: `${g.label}: ${g.res} ${g.us}-${g.them}, ${signed(g.net * 100, 1)} points per 100 plays` })), { xLabel: 'Expected points per 100 plays, offense minus defense', posLabel: 'More efficient', negLabel: 'Less efficient' })}
<p class="dim sm">Runs and passes only. Kicking, returns and penalties without a play aren't in this number, which is one way a less efficient team wins.</p>` : '');

  add('players', 'Players', players(d, code));

  const sp = me.splits, row = (label, r) => r.w + r.l + r.t ? [label, rec(r), signed(r.margin, 1)] : null;
  const Q = me.quarters && me.quarters.length === 4 ? me.quarters : null, K = me.kicks, KL = P.kick_league;
  add('splits', 'Splits', `<h2 id="splits">Splits</h2><div class="grid2">
<div><h3>Where and against whom</h3>${table(['', 'Record', 'Average margin'], [row('Home', sp.home), row('Away', sp.away), row('Neutral site', sp.neutral), row('Against teams with a winning record', sp.winning), row('Against everyone else', sp.other)].filter(Boolean))}
<p class="dim sm">"Winning record" means above .500 today, not on the day they played.</p></div>
${Q ? `<div><h3>By quarter</h3>${table(['Quarter', 'Scored', 'Allowed', 'Difference'], Q.map(([f, a], i) => [['1st', '2nd', '3rd', '4th'][i], f.toFixed(1), a.toFixed(1), signed(f - a, 1)]))}
<p class="dim sm">Points per game, overtime left out. <a href="/lucky/">Do fourth-quarter teams exist? →</a></p></div>` : ''}
${K ? `<div><h3>Field goals</h3>${table(['Distance', 'Made', `League since ${KL.from}`], KL.bins.map((b, i) => [esc(b.bin), K[i][1] ? `${K[i][0]} of ${K[i][1]}` : 'none tried', pct(b.made / b.att)]))}
<p class="dim sm">This season, regular season games. A few kicks either way is a small sample.</p></div>` : ''}</div>`);

  const H = me.history, full = H.filter(h => h[0] <= m.last_full_season), games = h => h[1] + h[2] + h[3];
  if (full.length >= 5) {
    const r = h => rec({ w: h[1], l: h[2], t: h[3] }), gap = h => (h[4] - h[5]) * games(h);
    const years = h => full.filter(x => x[4] === h[4]).map(x => x[0]).join(', ');
    const top = full.reduce((a, b) => b[4] > a[4] ? b : a), low = full.reduce((a, b) => b[4] < a[4] ? b : a);
    const lucky = full.reduce((a, b) => gap(b) > gap(a) ? b : a), un = full.reduce((a, b) => gap(b) < gap(a) ? b : a);
    add('history', `Since ${full[0][0]}`, `<h2 id="history">Every season since ${full[0][0]}</h2>
<p>${H[H.length - 1][0] > m.last_full_season ? 'Before this season, their best' : 'Their best'} record since ${full[0][0]} was ${r(top)} (${years(top)}) and their worst ${r(low)} (${years(low)}). In those years they most outran their scoring in ${lucky[0]} (${r(lucky)}, ${fmt(gap(lucky), 1)} wins more than their points predict) and most fell short of it in ${un[0]} (${r(un)}, ${fmt(-gap(un), 1)} fewer).</p>
${lines([{ name: 'Games won', cls: 'b', points: H.map(h => [h[0], +(h[4] * 100).toFixed(1)]) }, { name: 'Points predict', cls: 'c', points: H.map(h => [h[0], +(h[5] * 100).toFixed(1)]) }],
    { yLabel: 'Share of games won (%)', eras: m.eras, fmt: v => `${v}%`, yMin: 0, yMax: 100 })}
${viewData(['Season', 'Record', 'Points predict'], [...H].reverse().map(h => [h[0], r(h), `${fmt(h[5] * games(h), 1)} wins`]))}
<p class="dim sm">Regular season${H[H.length - 1][0] > m.last_full_season ? `; ${H[H.length - 1][0]} is still being played` : ''}. Includes seasons in earlier cities.</p>`);
  }
  return { toc: `<nav class="toc" aria-label="On this page">${toc.join('')}<a href="#games">Games</a></nav>`, body: parts.join('\n') };
}
