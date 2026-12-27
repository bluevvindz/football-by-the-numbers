// Every page. Sentences built from numbers update themselves; fixed sentences that depend on the data
// are guarded in claims.js (their exact wording is quoted there, so rewording here fails the build).
import { bars, calibration, divBars, esc, lines, scatter, table, viewData } from './charts.js';
import { profileSections } from './teamprofile.js';
import { LOGOS, SITE, asOf, fmt, niceDate, pct, rec, repeatWord, shortDate, signed, teamIndex } from './site.js';

export const badge = (g, size) => {
  if (!g) return '';
  const st = `--b1:${esc(g.c1 || '#333')};--b2:${esc(g.c2 || '#999')}${size ? `;width:${size}px;height:${size}px;font-size:${Math.round(size / 3)}px` : ''}`;
  return LOGOS && g.logo ? `<span class="badge logo" style="${st}" aria-hidden="true"><img src="${esc(g.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.remove('logo');this.remove()"><span>${esc(g.team)}</span></span>`
    : `<span class="badge" style="${st}" aria-hidden="true"><span>${esc(g.team)}</span></span>`;
};
const gdTeam = (gd, code) => (gd ? gd.teams.find(t => t.team === code) : null);
const teamName = (T, t) => (T[t] ? T[t].name : t);
const nick = (T, t) => (T[t] ? T[t].nickname : t);
const prob = p => `${Math.round(p * 100)}%`;
const hrefTeam = t => `/teams/${t.toLowerCase()}/`;
const lastEra = d => d.meta.eras[d.meta.eras.length - 1].name;
// An era label that starts where the data starts (e.g. "2006–2010" when a test begins in 2006).
const eraFrom = (d, name, start) => { const e = d.meta.eras.find(x => x.name === name); return e && start > e.from ? `${start}–${e.to}` : name; };

function gameCard(g, T) {
  const ph = g.p_home, fav = ph >= 0.5 ? g.home : g.away;
  return `<div class="game"><div class="row"><span><a href="${hrefTeam(g.away)}">${esc(nick(T, g.away))}</a> ${g.neutral ? 'vs' : 'at'} <a href="${hrefTeam(g.home)}">${esc(nick(T, g.home))}</a></span><span class="dim sm">${esc(shortDate(g.day))}</span></div>
  <div class="bar"><span style="width:${(1 - ph) * 100}%;background:var(--pos)"></span><span style="width:${ph * 100}%;background:var(--neg)"></span></div>
  <div class="row sm"><span>${esc(g.away)} ${prob(1 - ph)}</span><span class="dim">${esc(nick(T, fav))} favored</span><span>${esc(g.home)} ${prob(ph)}</span></div></div>`;
}

// ---------------------------------------------------------------- home

export function home(d, gd) {
  const T = teamIndex(d), st = [...d.teams.standings].sort((a, b) => b.over - a.over), m = d.meta;
  const r1 = v => Math.round(v * 10) / 10, over = st.filter(t => t.over >= 1.5), under = st.filter(t => t.over <= -1.5);
  const L = d.luck.close.lucky;
  const next = d.games.filter(g => d.next_games.includes(g.game_id));
  const top = st[0], bottom = st[st.length - 1];
  const body = `
<section class="bleed" id="field"><div class="wrap">
<div class="kicker">${m.season} season · ${asOf(m)}</div>
<h1>Which records are lucky, and which are good?</h1>
<p class="lede">Left to right: luck, meaning how many more (or fewer) games a team has won than its points scored and allowed predict. Bottom to top: how well it actually plays, by expected points added per play, offense minus defense. Top left is the team to watch: playing well, record says otherwise. Drag through the season or tap a team.</p>
<div class="hero"><div>
<div class="field" id="pitch" role="img" aria-label="Football field with every team placed by luck (left to right) and how well it plays (up and down)"></div>
<div class="ctrl"><button class="btn go" id="play" type="button">▶ Replay the season</button><label class="dim sm" for="wk">Week <b id="wkl" style="color:var(--ink)"></b></label><input type="range" id="wk" min="2" step="1"></div>
<div class="vlist" id="vlist"></div>
<p class="how">Midfield = exactly as many wins as scoring predicts. Every 10 yards toward the orange end zone is half a win more than predicted (usually from close games); toward the blue end zone, half a win fewer. The end zones start at 2.5 wins. Up and down: the dashed line is a league-average team; each sideline is a quarter of a point per play better or worse. Tables of the same numbers are further down this page.</p>
</div><aside id="tcard" class="card" aria-live="polite"><p class="loading">Loading teams…</p></aside></div>
<div class="tiles"><a class="tile" href="/odds/"><span class="kick">Matchup</span><b>Pick two teams</b><span>Rating cards, team colors head to head, and 1,000 simulated games.</span></a><a class="tile" href="/coach/"><span class="kick">You're the coach</span><b>Fourth down. Your call.</b><span>Real calls from this season, judged against every similar spot since 2018.</span></a><a class="tile" href="/race/"><span class="kick">Playoff race</span><b>You pick the winners</b><span>Tap who wins each remaining game and watch the playoff odds move.</span></a></div>
</div></section>
<h2>Which records are real?</h2>
<p class="lede">A win-loss record mixes skill with close calls that could have gone either way. Here is every team's record against what its points scored and allowed would predict. ${over.length} team${over.length === 1 ? ' has' : 's have'} won at least 1.5 more games than that, and ${under.length} ${under.length === 1 ? 'has' : 'have'} won at least 1.5 fewer.</p>
<p class="how">How to read it: bars to the right (orange) mean more wins than the scoring suggests, usually from winning close games. Bars to the left (blue) mean fewer. The record and close-game record (decided by 8 points or less) are next to each bar. Tap a team for its page.</p>
${divBars(st.map(t => ({ label: `${t.team} ${rec(t)}`, value: t.over, note: `close ${t.close_w}-${t.close_l}${t.close_t ? `-${t.close_t}` : ''}`, team: t.team,
    tip: `${teamName(T, t.team)}: ${rec(t)}. Points ${t.pf}-${t.pa} predict about ${fmt(t.expected_wins, 1)} wins. One-score games ${t.close_w}-${t.close_l}${t.close_t ? `-${t.close_t}` : ''}.` })),
    { xLabel: 'Wins above or below what points scored and allowed predict', posLabel: 'More wins than scoring suggests', negLabel: 'Fewer', href: r => hrefTeam(r.team) })}
${viewData(['Team', 'Record', 'Points for', 'Points against', 'Expected wins', 'Difference', 'One-score games'], st.map(t => [teamName(T, t.team), rec(t), t.pf, t.pa, fmt(t.expected_wins, 1), signed(t.over, 2), `${t.close_w}-${t.close_l}${t.close_t ? `-${t.close_t}` : ''}`]))}
<p class="src">Expected wins use the points formula (points for to the power 2.37, over the sum of both). Source: nflverse.</p>
<div class="card"><p class="verdict">Does it last? Teams that win most of their close games don't keep doing it.</p>
<p>Since ${d.luck.close.from}, ${L.team_seasons} teams won at least 75% of five or more one-score games. The next season they won ${pct(L.close_pct_next)} of their close games on average, and their overall win rate fell from ${pct(L.win)} to ${pct(L.win_next)}. Some of that fall happens to any team coming off a great season, but the close-game record itself drops back to about half. <a href="/lucky/">What carries over and what doesn't →</a></p></div>
${next.length ? `<h2>This week: who our model favors</h2><p class="dim">Week ${m.next_week} games still to play. Win chances from our rating model, which picks the winner about ${pct(d.scorecard.overall.model.accuracy)} of the time${d.scorecard.market ? '. The betting market does better, and <a href="/scorecard/">we show that too</a>' : ' (<a href="/scorecard/">our full record</a>)'}. <a href="/odds/">Pick any two teams →</a></p>
<div class="games">${next.map(g => gameCard(g, T)).join('')}</div>` : ''}
<h2>Explore</h2>
<div class="grid3">
<a class="card" href="/odds/" style="text-decoration:none"><h3>Pick two teams</h3><p class="dim">Win chance for any matchup, plus playoff odds from ${d.sim ? fmt(d.sim.sims) : 'thousands of'} simulated seasons.</p></a>
<a class="card" href="/players/" style="text-decoration:none"><h3>Who adds the most points</h3><p class="dim">Points each quarterback, runner and receiver adds, and which kinds of efficiency carry over.</p></a>
<a class="card" href="/myths/" style="text-decoration:none"><h3>Football myths, tested</h3><p class="dim">Fourth downs, clutch teams, home field, Thursday games, rest.</p></a>
<a class="card" href="/tendencies/" style="text-decoration:none"><h3>Team tendencies</h3><p class="dim">Who runs play action, screens and RPOs, and who blitzes.</p></a>
${d.market ? `<a class="card" href="/market/" style="text-decoration:none"><h3>What the betting lines get right</h3><p class="dim">How point spreads and totals did, by situation. No picks.</p></a>
` : `<a class="card" href="/coach/" style="text-decoration:none"><h3>You're the coach</h3><p class="dim">Call real fourth downs from this season, then see how each choice has gone.</p></a>
`}<a class="card" href="/refs/" style="text-decoration:none"><h3>Referees and flags</h3><p class="dim">Crews call games differently. Here's how, and the flags with the biggest swings.</p></a>
</div>
<h2>Every team</h2>
<div class="teamgrid">${d.teams.list.map(t => `<a href="${hrefTeam(t.team)}">${badge(gdTeam(gd, t.team), 30)}${esc(t.name)}</a>`).join('')}</div>`;
  return { path: '/', title: 'This season', body,
    description: `Every NFL team's ${m.season} record against what its scoring predicts. ${teamName(T, top.team)} lead at ${signed(top.over)} wins, ${teamName(T, bottom.team)} trail at ${signed(bottom.over)}. Updated with ${asOf(m)}.` };
}

// ---------------------------------------------------------------- odds

const homeEven = M => { const pe = 1 / (1 + 10 ** (-M.hfa_elo / 400)), z = M.coef.home + M.coef.logit_elo * Math.log(pe / (1 - pe)); return 1 / (1 + Math.exp(-z)); };

export function odds(d) {
  const T = teamIndex(d), m = d.meta, S = d.sim;
  const next = d.games.filter(g => d.next_games.includes(g.game_id));
  const opts = sel => d.teams.list.map(t => `<option value="${t.team}"${t.team === sel ? ' selected' : ''}>${esc(t.name)}</option>`).join('');
  const st = Object.fromEntries(d.teams.standings.map(t => [t.team, t]));
  const ranked = [...d.teams.list].sort((a, b) => d.model.elo[b.team] - d.model.elo[a.team]);
  const hw = d.trends.filter(r => r.home_win != null && r.season >= 2019 && r.season !== 2020 && r.season <= m.last_full_season);
  const hwPost = hw.length ? hw.reduce((t, r) => t + r.home_win, 0) / hw.length : null;
  let simHtml = '';
  if (S) {
    const divs = [...new Set(d.teams.list.map(t => t.division))];
    simHtml = `<h2>Playoff odds</h2><p class="dim">From playing out the ${S.games_left} remaining regular-season games ${fmt(S.sims)} times with the same win chances. Ties in the standings use the league's first tiebreakers (head-to-head, then division record, then conference record), then a coin flip. Later steps such as common games and strength of victory are skipped, so treat very close cases as rough. Each team's strength is also held fixed for the rest of the season, which makes these odds a bit too sure of themselves: read "over 99%" as very likely, not certain.</p>
    <div class="grid2">${divs.map(dv => {
      const ts = d.teams.list.filter(t => t.division === dv).sort((a, b) => S.teams[b.team].mean_wins - S.teams[a.team].mean_wins);
      return `<div class="card"><h3>${esc(dv)}</h3>${table(['Team', 'Now', 'Projected wins', 'Playoffs', 'Division', 'Top seed'], ts.map(t => {
        const s = S.teams[t.team];
        return [`<a href="${hrefTeam(t.team)}">${esc(t.nickname)}</a>`, rec(st[t.team]), `${fmt(s.mean_wins, 1)} <span class="dim sm">(${s.wins_p10}-${s.wins_p90})</span>`,
          s.playoffs > 0.995 ? '>99%' : s.playoffs < 0.005 ? '<1%' : prob(s.playoffs), s.division > 0.995 ? '>99%' : s.division < 0.005 ? '<1%' : prob(s.division),
          s.top_seed > 0.995 ? '>99%' : s.top_seed < 0.005 ? '<1%' : prob(s.top_seed)];
      }))}</div>`;
    }).join('')}</div><p class="src">Projected wins show the middle of the range, with the 10th to 90th percentile in brackets.</p>`;
  }
  const body = `
<div class="kicker">${m.season} season · ratings use ${asOf(m)}</div>
<h1>Pick two teams</h1>
<p class="lede">Choose any matchup and see each side's chance to win, from the same rating model we grade in public on <a href="/scorecard/">our record</a>. Then play it out 1,000 times.</p>
<section class="bleed" id="matchup"><div class="wrap">
<div class="ctrl"><select id="mh" aria-label="Home team">${opts(ranked[0].team)}</select><span class="dim">hosts</span><select id="ma" aria-label="Away team">${opts(ranked[1].team)}</select>
<span class="seg" role="group" aria-label="Venue"><button type="button" id="vh" aria-pressed="true">Home field</button><button type="button" id="vn" aria-pressed="false">Neutral site</button></span></div>
<div class="vs"><div id="cardH" class="card"><p class="loading">Loading…</p></div>
<div class="vsmid board"><div class="dim sm">Chance to win</div><div class="digits"><span id="ph"></span><span style="color:#5d5326"> · </span><span id="pa"></span></div>
<div class="dim sm" id="mtxt"></div><button class="btn go" id="sim" type="button" style="margin-top:12px;width:100%">Simulate 1,000 games</button>
<div id="simout"></div></div>
<div id="cardA" class="card"></div></div>
<div class="cmp" id="cmp"></div>
</div></section>
<p class="dim">Team ratings are ours, on a scale where 75 is league average and 99 is the ceiling (most teams land between 60 and 95). Overall is the model's strength rating, which carries some weight from past seasons; offense, defense, passing and running come from this season's play-by-play only.</p>
<p class="how">Built from two ratings: an Elo rating that moves after every game by how much a team won or lost by, and how many expected points a team adds per play, weighted toward recent games. For two evenly rated teams, the model gives the home team ${prob(homeEven(d.model))}. ${hwPost != null ? `Home teams actually won ${pct(hwPost, 1)} from 2019 to ${m.last_full_season} (leaving out 2020), so the model's home edge runs ${fmt((homeEven(d.model) - hwPost) * 100, 1)} percentage points high for an even matchup (see <a href="/myths/#home">home field</a> and <a href="/scorecard/">our record</a>).` : ''} ${d.model.coef.rest_diff > 0 ? 'This picker assumes both teams had equal rest. Scheduled games below and in the playoff odds also count rest: a team coming off extra rest gets a small bump.' : 'This picker assumes both teams had equal rest.'}</p>
${next.length ? `<h2>This week</h2><div class="games">${next.map(g => gameCard(g, T)).join('')}</div>` : ''}
${simHtml}
<h2>Power ratings</h2>
<p class="dim">Elo rating (about 1505 is average) and expected points added per play, offense minus defense, weighted toward recent games.</p>
${table(['#', 'Team', 'Record', 'Elo', 'Points added per play'], ranked.map((t, i) => [i + 1, `<a href="${hrefTeam(t.team)}">${esc(t.name)}</a>`, st[t.team] ? rec(st[t.team]) : '', fmt(d.model.elo[t.team]), signed(d.model.epa[t.team], 3)]))}
<p class="src">For fun and curiosity, not betting advice.${d.scorecard.market ? ' The betting market predicts games better than this model does.' : ''} <a href="/scorecard/">Our record</a> shows how often it's right.</p>`;
  return { path: '/odds/', title: 'Pick two teams: NFL win chances and playoff odds', body,
    description: `Win chance for any NFL matchup and ${m.season} playoff odds from ${d.sim ? fmt(d.sim.sims) : 'thousands of'} simulated seasons, from a model whose record is public.` };
}

// ------------------------------------------------------------ scorecard

function scorecardMarket(d) {
  const S = d.scorecard, o = S.overall, B = d.season_backtest, live = d.live, m = d.meta;
  const eraName = e => eraFrom(d, e.era, S.from);
  const eraRows = S.by_era.map(e => [eraName(e), `${pct(e.model.accuracy, 1)}`, `${pct(e.market.accuracy, 1)}`, fmt(e.model.games)]);
  const body = `
<div class="kicker">Our record</div>
<h1>How good is our model? Worse than the betting market.</h1>
<p class="lede">From ${S.from} to now, our model picked the winner in ${pct(o.model.accuracy, 1)} of ${fmt(o.model.games)} games. The betting market's favorite (from the moneylines in the nflverse schedule file) won ${pct(o.market.accuracy, 1)} of the same games. ${S.pickem_games ? `${S.pickem_games} games where the market had no favorite are left out of this count and kept in the Brier score below.` : ''} We show both, because a model that only shows its wins isn't worth trusting.</p>
<div class="grid3">
<div class="card"><div class="stat">${pct(o.model.accuracy, 1)}</div><p>Our model, winners picked, ${S.from} to ${S.to}</p></div>
<div class="card"><div class="stat">${pct(o.market.accuracy, 1)}</div><p>Betting market favorite, same games</p></div>
${liveCard(live)}
</div>
<p class="how">How we tested it: every season is predicted by a blend fit only on earlier seasons, using only games played before each kickoff. One honest caveat: the rating settings (how fast Elo moves, how quickly recent games fade) were chosen by us with all seasons in view, so the cleanest test is the live record. Ties are left out. Market odds are the closing moneylines with the bookmaker's margin removed.</p>
<p>Another way to grade forecasts is the Brier score, the average squared miss on the probability (lower is better; always saying 50% scores 0.25). Ours is ${o.model.brier.toFixed(3)}, the market's ${o.market.brier.toFixed(3)}.</p>
<h2>By era</h2>
${bars(S.by_era.flatMap(e => [{ label: `${eraName(e)}: our model`, value: e.model.accuracy * 100, cls: 'neg', tip: `${eraName(e)}: our model ${pct(e.model.accuracy, 1)} of ${fmt(e.model.games)} games` },
    { label: `${eraName(e)}: betting market`, value: e.market.accuracy * 100, cls: 'pos', tip: `${eraName(e)}: market ${pct(e.market.accuracy, 1)}` }]), { xLabel: 'Share of games where the favorite won (%)', fmt: v => `${v.toFixed(1)}%`, min: 50, max: 72 })}
${viewData(['Era', 'Our model', 'Betting market', 'Games'], eraRows)}
${S.by_era.length === d.meta.eras.length && S.by_era.every(e => e.market.accuracy > e.model.accuracy && e.market.brier < e.model.brier) ? `<p>The market beat us in every era, on both winners picked and the Brier score.</p>` : `<p>Era by era, the market ${S.by_era.filter(e => e.market.accuracy > e.model.accuracy).length} of ${S.by_era.length} times picked more winners.</p>`}
<h2>Season by season</h2>
${lines([{ name: 'Betting market', cls: 'b', points: S.by_season.map(s => [s.season, +(s.market.accuracy * 100).toFixed(1)]) },
    { name: 'Our model', cls: 'a', points: S.by_season.map(s => [s.season, +(s.model.accuracy * 100).toFixed(1)]) }],
    { yLabel: 'Winners picked (%)', eras: m.eras.filter(e => e.to >= S.from).map(e => ({ ...e, from: Math.max(e.from, S.from) })), fmt: v => `${v}%`, yMin: 55, yMax: 75 })}
<h2>When it says 70%, does it happen 70% of the time?</h2>
<div class="grid2"><div>${calibration([{ name: 'Our model', cls: 'a', bins: S.calibration }, { name: 'Betting market', cls: 'b', bins: S.calibration_market }])}</div>
<div><p class="how">How to read it: each dot groups games where a forecaster gave the home team about the same chance. On the dashed line, things happened exactly as often as predicted. Blue is our model, orange is the market.</p>
<p>Both stay close to the line. Ours runs a few points high in the middle. When our model and the market picked different winners (${fmt(S.disagree.games)} games), our pick won ${fmt(S.disagree.model_right)} times, ${pct(S.disagree.model_right / S.disagree.games)}.</p></div></div>
<h2>Season win totals</h2>
<p>Halfway through a season (Week ${B.week}), adding Elo win chances for the remaining games (ratings updated through every game so far) to the wins a team already has misses its final win total by ${B.model_miss} wins on average, ${B.from} to ${B.to}. Keeping the current pace misses by ${B.pace_miss}; pulling the current pace halfway to .500 misses by ${B.half_miss}. Elo beat that simple rule in ${B.seasons_model_beats_half} of ${B.seasons} seasons. This is a look back: Elo's settings were picked with hindsight.</p>
${S.this_season ? `<h2>This season so far</h2><p>${m.season}: our model ${S.this_season.model.right} of ${S.this_season.model.games} (${pct(S.this_season.model.accuracy, 1)}), the market ${S.this_season.market.right} of ${S.this_season.market.games} (${pct(S.this_season.market.accuracy, 1)}).</p>` : ''}
<p class="src">Odds lines come from the nflverse schedule file. We never show a line for an upcoming game. Nothing here is betting advice.</p>`;
  return { path: '/scorecard/', title: 'Our model vs the betting market', body,
    description: `Our NFL model picked ${pct(o.model.accuracy, 1)} of winners since ${S.from}; the betting market ${pct(o.market.accuracy, 1)}. Full record, by era, with calibration.` };
}

function liveCard(live) {
  if (!live.games) return `<div class="card"><div class="stat">Started</div><p>Our live record ${live.started ? `starts with games from ${niceDate(live.started.slice(0, 10))}` : 'starts with the next games'}. Each pick is saved with a timestamp before kickoff and never changed after.</p></div>`;
  return `<div class="card"><div class="stat">${live.right} of ${live.games}</div><p>Picked right since we started saving picks${live.started ? ` (${niceDate(live.started.slice(0, 10))})` : ''}, each one the last pick our pipeline saved before kickoff. ${live.games < 100 ? 'Still a small sample.' : ''}</p></div>`;
}

export function scorecard(d) {
  if (d.scorecard.market) return scorecardMarket(d);
  const S = d.scorecard, o = S.overall, B = d.season_backtest, live = d.live, m = d.meta;
  const eraName = e => eraFrom(d, e.era, S.from);
  const body = `
<div class="kicker">Our record</div>
<h1>How good is our model?</h1>
<p class="lede">From ${S.from} to now, our model picked the winner in ${pct(o.model.accuracy, 1)} of ${fmt(o.model.games)} games. Every pick is shown here, good seasons and bad, because a model that only shows its wins isn't worth trusting.</p>
<div class="grid3">
<div class="card"><div class="stat">${pct(o.model.accuracy, 1)}</div><p>Winners picked, ${S.from} to ${S.to}, each season predicted by a model fit only on earlier seasons</p></div>
<div class="card"><div class="stat">${o.model.brier.toFixed(3)}</div><p>Brier score: the average squared miss on the probability (lower is better; always saying 50% scores 0.250)</p></div>
${liveCard(live)}
</div>
<p class="how">How we tested it: every season is predicted by a blend fit only on earlier seasons, using only games played before each kickoff. One honest caveat: the rating settings (how fast Elo moves, how quickly recent games fade) were chosen by us with all seasons in view, so the cleanest test is the live record. Ties are left out. We don't compare with betting lines: the free historical lines we found have no documented source, so we left them out.</p>
<h2>By era</h2>
${bars(S.by_era.map(e => ({ label: eraName(e), value: e.model.accuracy * 100, cls: 'neg', tip: `${eraName(e)}: ${pct(e.model.accuracy, 1)} of ${fmt(e.model.games)} games` })), { xLabel: 'Share of games where our pick won (%)', fmt: v => `${v.toFixed(1)}%`, min: 50, max: 72 })}
${viewData(['Era', 'Winners picked', 'Brier score', 'Games'], S.by_era.map(e => [eraName(e), pct(e.model.accuracy, 1), e.model.brier.toFixed(3), fmt(e.model.games)]))}
<h2>Season by season</h2>
${lines([{ name: 'Our model', cls: 'a', points: S.by_season.map(s => [s.season, +(s.model.accuracy * 100).toFixed(1)]) }],
    { yLabel: 'Winners picked (%)', eras: m.eras.filter(e => e.to >= S.from).map(e => ({ ...e, from: Math.max(e.from, S.from) })), fmt: v => `${v}%`, yMin: 55, yMax: 75 })}
<h2>When it says 70%, does it happen 70% of the time?</h2>
<div class="grid2"><div>${calibration([{ name: 'Our model', cls: 'a', bins: S.calibration }])}</div>
<div><p class="how">How to read it: each dot groups games where the model gave the home team about the same chance. On the dashed line, things happened exactly as often as predicted.</p></div></div>
<h2>Season win totals</h2>
<p>Halfway through a season (Week ${B.week}), adding Elo win chances for the remaining games (ratings updated through every game so far) to the wins a team already has misses its final win total by ${B.model_miss} wins on average, ${B.from} to ${B.to}. Keeping the current pace misses by ${B.pace_miss}; pulling the current pace halfway to .500 misses by ${B.half_miss}. Elo beat that simple rule in ${B.seasons_model_beats_half} of ${B.seasons} seasons. This is a look back: Elo's settings were picked with hindsight.</p>
${S.this_season ? `<h2>This season so far</h2><p>${m.season}: our model picked ${S.this_season.model.right} of ${S.this_season.model.games} winners (${pct(S.this_season.model.accuracy, 1)}).</p>` : ''}
<p class="src">Nothing here is betting advice.</p>`;
  return { path: '/scorecard/', title: 'How good is our NFL model? Every pick, graded', body,
    description: `Our NFL model picked ${pct(o.model.accuracy, 1)} of winners since ${S.from}, every season predicted only from earlier ones. Full record, by era, with calibration.` };
}

// ---------------------------------------------------------------- lucky

export function lucky(d) {
  const L = d.luck, Q = d.quarters, era = d.meta.eras.map(e => e.name).filter(n => L.stats[0].repeat[n] != null);
  const c = L.close;
  const rowsAll = L.stats.map(s => ({ label: s.label, value: s.repeat.all, tip: `${s.label}: ${s.repeat.all.toFixed(2)} (${repeatWord(s.repeat.all)})`, cls: s.repeat.all >= 0.3 ? 'neg' : s.repeat.all >= 0.15 ? 'mute' : 'pos' }));
  const body = `
<div class="kicker">Lucky or good?</div>
<h1>What carries over, and what is a coin flip</h1>
<p class="lede">We split every team's season in half and asked which numbers from the first half show up again in the second. Efficiency carries over. Close-game records, fumble recoveries and turnover margin mostly don't.</p>
<p class="how">How to read it: 1 would mean the first half perfectly predicts the second; 0 means no connection at all. ${fmt(L.halves.team_seasons)} team-seasons, ${L.halves.from} to ${L.halves.to}. Blue bars carry over, grey ones a little, orange ones barely or not at all.</p>
${bars(rowsAll, { xLabel: 'How much the first half of a season predicts the second (correlation)', fmt: v => v.toFixed(2), min: -0.1, max: 0.7 })}
${viewData(['Stat', ...era.map(e => `Carry-over, ${e}`), 'All seasons'], L.stats.map(s => [s.label, ...era.map(e => s.repeat[e].toFixed(2)), s.repeat.all.toFixed(2)]))}
<p>The pattern is the same in every era with enough teams to check: ${era.join(', ')}. The 2020 season (32 teams) is too small on its own and is left out of the era columns.</p>
<h2>Close games even out</h2>
<div class="grid2">
<div class="card"><div class="stat pos">${pct(c.lucky.close_pct)} → ${pct(c.lucky.close_pct_next)}</div><p>${c.lucky.team_seasons} teams that ${esc(c.lucky.group)}: their close-game win rate the next season. Overall win rate went from ${pct(c.lucky.win)} to ${pct(c.lucky.win_next)}.</p></div>
<div class="card"><div class="stat neg">${pct(c.unlucky.close_pct)} → ${pct(c.unlucky.close_pct_next)}</div><p>${c.unlucky.team_seasons} teams that ${esc(c.unlucky.group)}: next season. Overall win rate went from ${pct(c.unlucky.win)} to ${pct(c.unlucky.win_next)}.</p></div></div>
<p class="dim sm">2020 is left out of the era table: too few teams fit either group that season.</p>
${viewData(['Group', 'Era', 'Teams', 'Close-game win rate next season', 'Change in overall win rate'], [c.lucky, c.unlucky].flatMap(g => g.by_era.map(e => [g.group, e.era, e.n, pct(e.close_pct_next), signed(e.win_change * 100, 0) + ' points'])))}
<p>Part of that drop is ordinary: good seasons tend to be followed by more ordinary ones. But the close-game record itself snaps back to about half, which is what a coin flip would do.</p>
<h2>"Fourth-quarter teams" and slow starters</h2>
<p class="verdict">Being a strong finisher or a slow starter doesn't repeat.</p>
<p>A team's scoring margin in a given quarter carries over only a little (${Object.entries(Q.raw).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}), and that is mostly good teams being good. Take out a team's margin in the other quarters and what's left, being better in the 4th quarter than in the rest of the game, carries over at ${Q.relative.Q4.toFixed(2)}. Starting slowly carries over at ${Q.relative.Q1.toFixed(2)}. Both are about zero, ${fmt(Q.team_seasons)} team-seasons, ${Q.from} to ${Q.to}.</p>
${viewData(['Era', 'Team-seasons', '"Closer" carry-over', '"Slow start" carry-over'], Q.by_era.map(e => [e.era, e.team_seasons, e.closer.toFixed(2), e.slow_start.toFixed(2)]))}
<p class="src">Close game = decided by 8 points or less (one score). Points added per play = expected points added (EPA), from the nflverse model. Source: nflverse play-by-play.</p>`;
  return { path: '/lucky/', title: 'Lucky or good: what carries over in football', body,
    description: 'Which NFL stats carry over from one half of a season to the next. Close-game records, fumble recoveries and fourth-quarter comebacks mostly do not.' };
}

// -------------------------------------------------------------- players

export function players(d) {
  const P = d.players, m = d.meta
  // full leaderboards; the browser shows the top 12, or every player on the team picked in the filter
  const ld = (key, unit) => { const L = P.leaders[key] || [];
    return `<div class="tablewrap"><table class="lb" data-n="12"><thead><tr><th>NFL rank</th><th>Player</th><th>Team</th><th>${unit}</th><th>Points added</th><th>Per play</th></tr></thead><tbody>${L.map((r, i) => `<tr data-team="${esc(r.team)}"${i >= 12 ? ' hidden' : ''}><td>${i + 1}</td><td>${esc(r.name)}</td><td><a href="${hrefTeam(r.team)}">${esc(r.team)}</a></td><td>${fmt(r.plays)}</td><td>${signed(r.epa, 1)}</td><td>${signed(r.per_play, 2)}</td></tr>`).join('')}</tbody></table></div><p class="dim sm lbnote">Top 12 of ${L.length} with enough plays to rank.</p>`; };
    const body = `
<div class="kicker">Players</div>
<h1>Who adds the most points</h1>
<p class="lede">Every play changes a team's expected points. Add those changes up by player and you get how much each quarterback, runner and receiver added. It's a widely used public measure of player value, with big gaps: it doesn't adjust for the supporting cast, and linemen and most defenders get no credit, so we don't rank them.</p>
<h2>What carries over from one season to the next</h2>
${bars(P.repeat.map(r => ({ label: r.label, value: r.r, cls: r.r >= 0.35 ? 'neg' : r.r >= 0.25 ? 'mute' : 'pos', tip: `${r.label}: ${r.r.toFixed(2)} across ${fmt(r.pairs)} player-season pairs` })), { xLabel: "How much a player's efficiency one season predicts the next (correlation)", fmt: v => v.toFixed(2), min: 0, max: 0.7 })}
<p>${(() => { const ok = d.meta.eras.map(e => e.name).filter(n => P.repeat.every(r => (r.by_era.find(b => b.era === n) || {}).pairs >= 40)); const holds = ok.filter(n => { const g = k => P.repeat.find(r => r.role === k).by_era.find(b => b.era === n).r; return g('QB') > g('REC') && g('REC') > g('RB'); }); return `Quarterbacks' efficiency carries over the most and running backs' the least in ${holds.length === ok.length ? `every period with 40 or more player pairs in each group (${ok.map(n => eraFrom(d, n, P.repeat[0].first_season)).join(', ')})` : `${holds.length} of ${ok.length} periods with 40 or more player pairs in each group`}. In 2020 alone the samples are too small to rank.`; })()}${P.rec_excluded && P.rec_excluded.length ? ` Pass-catcher numbers leave out ${P.rec_excluded[0]} to ${P.rec_excluded[P.rec_excluded.length - 1]}: in those seasons the play-by-play doesn't name the receiver on incomplete passes, so per-target numbers would count only catches.` : ''} Players who changed teams carry over less: for them it is ${P.repeat.map(r => `${r.r_new_team.toFixed(2)} (${r.role === 'QB' ? 'quarterbacks' : r.role === 'RB' ? 'running backs' : 'pass catchers'})`).join(', ')}.</p>
${viewData(['Position', ...d.meta.eras.map(e => e.name).filter(n => P.repeat.some(r => r.by_era.some(b => b.era === n))).map(n => eraFrom(d, n, P.repeat[0].first_season)), 'All', 'Stayed on team', 'Changed teams'],
    P.repeat.map(r => [r.label, ...d.meta.eras.map(e => e.name).filter(n => P.repeat.some(x => x.by_era.some(b => b.era === n))).map(n => { const b = r.by_era.find(x => x.era === n); return b ? b.r.toFixed(2) : ''; }), r.r.toFixed(2), r.r_same_team.toFixed(2), r.r_new_team.toFixed(2)]))}
<p class="dim sm">Efficiency is measured against each season's league average, so league-wide changes don't count. Seasons ${P.repeat[0].first_season} on.</p>
<h3>Running backs and age</h3>
${table(['Age', 'Players', 'Change in carries next season', 'Change in points added per carry'], P.rb_age.map(a => [a.age, a.players, signed(a.carries_change, 0), signed(a.per_carry_change, 3)]))}
<p class="dim">Running backs with 50+ carries. From about 26, workload falls each year. Efficiency per carry changes much less, partly because only the better older backs keep playing.</p>
<h2>${m.season} leaders so far</h2>
<div class="teamfilter"><label for="pteam" class="dim">Show</label><select id="pteam" class="teampick" data-for=".lb"><option value="">All NFL (top 12)</option>${[...d.teams.list].sort((a, b) => a.name.localeCompare(b.name)).map(t => `<option value="${t.team}">${esc(t.name)}</option>`).join('')}</select><span class="dim sm">Ranks stay league-wide, so you can see where a team's players stand.</span></div>
<div class="grid2"><div><h3>Quarterbacks</h3>${ld(`${m.season}_QB`, 'Dropbacks')}</div><div><h3>Pass catchers</h3>${ld(`${m.season}_REC`, 'Targets')}</div></div>
<h3>Running backs</h3>${ld(`${m.season}_RB`, 'Carries')}
<p class="src">Points added = expected points added (EPA) from the nflverse model. Quarterbacks include sacks and scrambles.</p>`;
  return { path: '/players/', title: 'NFL player value: points added', body,
    description: `Which NFL quarterbacks, receivers and running backs add the most points, and which kinds of efficiency carry over. ${m.season} leaders updated daily.` };
}

// ------------------------------------------------------------ tendencies

export function tendencies(d) {
  const X = d.tendencies, T = teamIndex(d);
  if (!X) return { path: '/tendencies/', title: 'Team tendencies', body: `<h1>Team tendencies</h1><p class="lede">Play-type charting isn't available right now. This page comes back when it is.</p>`, description: 'How NFL teams like to play.' };
  const t = X.teams.filter(r => r.play_action != null);
  const lg = X.league[X.league.length - 1];
  const sortBy = k => [...t].sort((a, b) => b[k] - a[k]);
  const pa = sortBy('play_action'), bl = [...X.teams.filter(r => r.blitz != null)].sort((a, b) => b.blitz - a.blitz);
  const body = `
<div class="kicker">${X.season} season · charted plays</div>
<h1>Team tendencies</h1>
<p class="lede">How each offense likes to play and how each defense likes to rush, from FTN's hand-charted play data (${X.coverage ? `${fmt(X.coverage.plays)} of ${fmt(X.coverage.eligible_plays)} plays charted so far in ${X.season}; charting arrives a day or two after games` : 'charting arrives a day or two after games'}). ${esc(teamName(T, pa[0].team))} use play action the most (${pct(pa[0].play_action)} of dropbacks); ${esc(teamName(T, bl[0].team))} blitz the most (${pct(bl[0].blitz)} of opponents' dropbacks).</p>
<h2>Play action</h2>
${bars(pa.map(r => ({ label: teamName(T, r.team), team: r.team, value: r.play_action * 100, cls: 'neg', tip: `${teamName(T, r.team)}: play action on ${pct(r.play_action, 1)} of dropbacks; ${signed(r.pa_epa, 2)} points per play with it, ${signed(r.other_epa, 2)} without` })), { xLabel: 'Share of dropbacks with a play fake (%)', fmt: v => `${v.toFixed(0)}%` })}
<p>Across the league in ${lg.season}, a dropback with play action gained ${signed(lg.pa_epa, 2)} expected points per play, one without ${signed(lg.other_epa, 2)}. Teams pick when to fake, often in friendlier situations, so not all of that gap is the fake itself.</p>
<h2>Everything, every team</h2>
${table(['Team', 'Play action', 'Screens', 'RPOs', 'Pre-snap motion', 'Defense: blitz rate'], X.teams.map(r => [`<a href="${hrefTeam(r.team)}">${esc(teamName(T, r.team))}</a>`, r.play_action != null ? pct(r.play_action) : '', r.screen != null ? pct(r.screen) : '', r.rpo != null ? pct(r.rpo, 1) : '', r.motion != null ? pct(r.motion) : '', r.blitz != null ? pct(r.blitz) : '']), { cls: 'sortable' })}
<h2>League trend</h2>
${table(['Season', 'Play action share', 'With play action', 'Without', 'Blitz rate'], X.league.map(r => [r.season, pct(r.play_action, 1), signed(r.pa_epa, 3), signed(r.other_epa, 3), pct(r.blitz, 1)]))}
<p class="dim">Points columns are expected points added per dropback. Play action, screens and RPOs are shares of dropbacks, motion is a share of all plays, blitz rate is the share of opponents' dropbacks where FTN charted at least one blitzer (a defender who isn't a usual rusher; some of these plays still rush only four).</p>
<p class="src">Charting: FTN Data via nflverse, CC BY-SA 4.0 (these tables are shared under the same license). Route types are not in any open dataset, so we don't show them.</p>`;
  return { path: '/tendencies/', title: 'NFL team tendencies: play action, screens, RPOs, blitzes', body,
    description: `Which NFL teams run the most play action, screens and RPOs, and which defenses blitz the most, ${X.season}.` };
}

// ----------------------------------------------------------------- myths

export function myths(d) {
  const M = d.myths, tr = d.trends, m = d.meta, Q = d.quarters;
  const fd = M.fourth_down, last = fd[fd.length - 1], first = fd[0];
  const seasons = tr.filter(r => r.season <= m.last_full_season || r.season === m.season);
  const eras = m.eras;
  const hw = tr.filter(r => r.home_win != null);
  const avgOf = (a, k) => a.reduce((t, r) => t + r[k], 0) / a.length;
  const pre = hw.filter(r => r.season <= 2018), post = hw.filter(r => r.season >= 2019 && r.season !== 2020 && r.season <= m.last_full_season);
  const t19 = hw.find(r => r.season === 2019), t20 = hw.find(r => r.season === 2020);
  const c = M.cold, th = M.thursday, rs = M.rest;
  const body = `
<div class="kicker">Myths, tested</div>
<h1>Football myths, tested era by era</h1>
<p class="lede">Things every fan has heard, checked against the data, era by era.</p>
<div class="toc"><a href="#fourth">Going for it on fourth down</a> · <a href="#clutch">Clutch teams</a> · <a href="#home">Home field</a> · ${c ? '<a href="#cold">Dome teams in the cold</a> · ' : ''}<a href="#thursday">Thursday games</a> · <a href="#rest">Rest</a> · <a href="#changed">How the game changed</a></div>

<h2 id="fourth">"Going for it on fourth down is reckless"</h2>
<p class="verdict">Not on fourth and short near midfield: in every era, teams that went for it gained more expected points than teams that kicked.</p>
${bars(fd.flatMap(e => [{ label: `${e.era}: went for it`, value: e.go_epa, cls: 'pos', tip: `${e.era}: went for it ${e.go_n} times, converted ${pct(e.conv)}, ${signed(e.go_epa, 2)} expected points per decision` },
    { label: `${e.era}: punted or kicked`, value: e.kick_epa, cls: 'neg', tip: `${e.era}: kicked ${e.kick_n} times, ${signed(e.kick_epa, 2)} expected points per decision` }]),
    { xLabel: 'Expected points gained per decision', fmt: v => signed(v, 2), min: -0.6, max: 0.8 })}
<p>Fourth and 1 or 2, between the 40s, game still in doubt, first three quarters. Teams went for it ${pct(first.go_rate)} of the time in ${first.era} and ${pct(last.go_rate)} in ${last.era}, and still converted about as often (${pct(first.conv)} then, ${pct(last.conv)} now). Teams choose when to go, so part of the gap is them picking good spots: in ${last.era}, teams that went needed ${fmt(last.go_yds, 2)} yards on average, against ${fmt(last.kick_yds, 2)} for teams that kicked.</p>

<h2 id="clutch">"They're a fourth-quarter team"</h2>
<p>Doesn't repeat. Being better in the 4th quarter than in the rest of the game carries over from one half-season to the next at ${Q.relative.Q4.toFixed(2)}, where 0 means not at all. <a href="/lucky/">More on what carries over →</a></p>

<h2 id="home">"Home field is worth three points"</h2>
<p class="verdict">It's smaller than it used to be.</p>
${lines([{ name: 'Home team win rate', cls: 'a', points: hw.filter(r => r.season <= m.last_full_season).map(r => [r.season, +(r.home_win * 100).toFixed(1)]) }], { yLabel: 'Home teams won (%)', eras, fmt: v => `${v}%`, yMin: 45, yMax: 65, ref: 50 })}
<p>From ${pre[0].season} to 2018, home teams won ${pct(avgOf(pre, 'home_win'), 1)} of games, by ${fmt(avgOf(pre, 'home_margin'), 1)} points on average. From 2019 to ${m.last_full_season}, leaving out 2020, they won ${pct(avgOf(post, 'home_win'), 1)}, by ${fmt(avgOf(post, 'home_margin'), 1)} points. The drop showed up in 2019 (${pct(t19.home_win, 1)}), a season before fans left, so empty stadiums in 2020 (${pct(t20.home_win, 1)}) don't look like the whole story, though one season is a small sample.</p>

${c ? `<h2 id="cold">"Dome teams can't win in the cold"</h2>
<p class="verdict">${(() => { const e = c.by_era, noise = Math.abs(c.gap_vs_spread) < 2 * c.gap_se; if (e.length >= 2 && e.some(x => x.gap_vs_spread > 0) && e.some(x => x.gap_vs_spread < 0) && e.every(x => x.gap_se && x.gap_se > 1.5) && noise) return 'No steady pattern. The estimate changed sign between eras, with wide uncertainty.'; if (noise) return 'No clear effect: the difference is within what chance alone produces.'; return `Across all seasons, dome visitors did ${c.gap_vs_spread > 0 ? 'worse' : 'better'} than the line expected, by ${fmt(Math.abs(c.gap_vs_spread), 1)} points.`; })()}</p>
<p>Outdoor games where the area temperature at kickoff was 35°F or colder, ${c.from} to ${c.to}. A visitor counts as a dome team if most of its home games that season were under a roof. We compare how much the home team won by, beyond the point spread, against dome visitors and against everyone else (a negative difference means dome visitors did better than the line expected).</p>
${table(['Era', 'Games vs dome visitors', 'Home team beat the spread by (dome visitors)', '(other visitors)', 'Difference'], [...c.by_era.map(e => [esc(e.era), e.dome_visitors.games, signed(e.dome_visitors.home_vs_spread), signed(e.other_visitors.home_vs_spread), signed(e.gap_vs_spread)]), ['All', c.dome_visitors.games, signed(c.dome_visitors.home_vs_spread), signed(c.other_visitors.home_vs_spread), signed(c.gap_vs_spread)]])}
<p>Across all seasons the difference is ${signed(c.gap_vs_spread)} points, give or take about ${fmt(2 * c.gap_se, 1)}${Math.abs(c.gap_vs_spread) < 2 * c.gap_se ? ", so we can't tell it from zero" : ', more than chance alone usually produces'}.${c.by_era.every(e => e.dome_visitors.games < 100) ? ' With only a few dozen games per era, none of these is precise.' : ''}</p>

` : ''}<h2 id="thursday">"The home team wins on Thursday"</h2>
<p class="verdict">A bit more often, but not clearly more than chance.</p>
<p>Leaving out the season opener and Thanksgiving, home teams won ${pct(th.thursday.home_win, 1)} of ${th.thursday.games} Thursday games since ${th.from}, against ${pct(th.other.home_win, 1)} on other days. ${th.by_era.map(e => `${esc(eraFrom(d, e.era, th.from))}: ${pct(e.thursday.home_win, 1)} vs ${pct(e.other.home_win, 1)}`).join('; ')}. With ${th.thursday.games} Thursday games, the range chance alone could produce is about ±${fmt(200 * Math.sqrt(th.thursday.home_win * (1 - th.thursday.home_win) / th.thursday.games + th.other.home_win * (1 - th.other.home_win) / th.other.games), 1)} points, wider than the gap.</p>

<h2 id="rest">"Extra rest helps"</h2>
<p class="verdict">Rested home teams won by more on average, but not in every era, and stronger teams may get the rest.</p>
${table(['Era', 'Home team had 4+ more days', 'Equal rest', 'Home team had 4+ fewer days'], [...rs.by_era.map(e => [esc(eraFrom(d, e.era, rs.from)), `${signed(e.home_4plus_more.home_margin)} (${e.home_4plus_more.games})`, `${signed(e.equal.home_margin)} (${e.equal.games})`, `${signed(e.home_4plus_less.home_margin)} (${e.home_4plus_less.games})`]),
  ['All', `${signed(rs.home_4plus_more.home_margin)} (${rs.home_4plus_more.games})`, `${signed(rs.equal.home_margin)} (${rs.equal.games})`, `${signed(rs.home_4plus_less.home_margin)} (${rs.home_4plus_less.games})`]])}
<p class="dim sm">Average home margin in points, games in brackets. The extra-rest edge shows in ${rs.by_era.filter(e => e.home_4plus_more.home_margin > e.equal.home_margin + 1).length} of ${rs.by_era.length} eras. Raw margins: rested teams aren't adjusted for how good they are.</p>
<h2 id="changed">How the game changed</h2>
<div class="grid2">
<div><h3>Long field goals</h3>${lines([{ name: 'Made, 50+ yards', cls: 'b', points: seasons.filter(r => r.season <= m.last_full_season).map(r => [r.season, +(r.fg50_make * 100).toFixed(1)]) }], { yLabel: 'Make rate on 50+ yard tries (%)', eras, fmt: v => `${v}%`, width: 520, height: 260 })}
<p class="dim">${seasons[0].fg50_att} tries from 50+ in ${seasons[0].season}; ${tr.find(r => r.season === m.last_full_season).fg50_att} in ${m.last_full_season}.</p></div>
<div><h3>Going for it on fourth and short</h3>${lines([{ name: 'Went for it', cls: 'b', points: seasons.filter(r => r.season <= m.last_full_season).map(r => [r.season, +(r.go_short_mid * 100).toFixed(1)]) }], { yLabel: 'Fourth and 1-2 near midfield (%)', eras, fmt: v => `${v}%`, width: 520, height: 260 })}</div>
<div><h3>Kickoff touchbacks</h3>${lines([{ name: 'Touchbacks', cls: 'a', points: seasons.filter(r => r.season <= m.last_full_season).map(r => [r.season, +(r.ko_touchback * 100).toFixed(1)]) }], { yLabel: 'Kickoffs ending in a touchback (%)', eras, fmt: v => `${v}%`, width: 520, height: 260 })}
<p class="dim">Kickoffs moved to the 35 in 2011; new kickoff formats in 2024 and 2025.</p></div>
<div><h3>Passing on early downs</h3>${lines([{ name: 'Pass rate', cls: 'a', points: seasons.filter(r => r.season <= m.last_full_season).map(r => [r.season, +(r.neutral_pass * 100).toFixed(1)]) }], { yLabel: 'Pass rate, 1st and 2nd down, game in doubt (%)', eras, fmt: v => `${v}%`, width: 520, height: 260 })}</div>
</div>
${viewData(['Season', 'Home win rate', '4th and short: went for it', '50+ yd FG tries', '50+ yd make rate', 'Touchback rate', 'Early-down pass rate', 'Two-point tries'], tr.map(r => [r.season, r.home_win != null ? pct(r.home_win, 1) : '', pct(r.go_short_mid), r.fg50_att, pct(r.fg50_make), pct(r.ko_touchback), pct(r.neutral_pass), r.two_pt]))}
<p class="src">Regular season only. Source: nflverse play-by-play and schedules. Kickoff weather: Open-Meteo (ERA5), for the stadium's area at the kickoff hour, not a reading on the field.</p>`;
  return { path: '/myths/', title: 'Football myths, tested with data', body,
    description: `Fourth downs, clutch teams, home field, ${c ? 'dome teams in the cold, ' : ''}Thursday games: NFL myths checked against every play since 1999.` };
}

// ---------------------------------------------------------------- market

export function market(d) {
  if (!d.market) return null;
  const K = d.market;
  const rows = K.situations.filter(r => r.games >= 30);
  const body = `
<div class="kicker">Betting lines</div>
<h1>What the betting lines get right</h1>
<p class="lede">Closing point spreads and over/under totals for ${fmt(K.games)} regular-season games, ${K.from} to ${K.to}. A line is "right" on average when each side wins about half the time. This is a scorecard of the lines, not advice: we don't make picks.</p>
${bars(rows.map(r => ({ label: r.situation, value: r.share * 100, cls: 'neg', tip: `${r.situation}: ${pct(r.share, 1)} of ${fmt(r.games)} games (likely range ${pct(r.lo, 1)} to ${pct(r.hi, 1)})` })),
    { xLabel: 'Share of games (%). 50% means the line was even', fmt: v => `${v.toFixed(1)}%`, min: 40, max: 60 })}
<p class="how">How to read it: 50% means the line split the outcomes evenly. Hover for the range chance alone could produce, widened because we test eight situations at once. ${rows.filter(r => r.lo > 0.5 || r.hi < 0.5).length ? `Only ${rows.filter(r => r.lo > 0.5 || r.hi < 0.5).map(r => esc(r.situation.toLowerCase())).join(' and ')} landed outside that range, across all seasons.` : 'None landed outside that range.'} A bettor needs to win about 52.4% at standard prices just to break even, before any of that. Pushes (exactly on the line) are left out.</p>
<p class="dim sm">Weather is the hourly reading at kickoff for the stadium's area (Open-Meteo, ERA5 reanalysis), not a measurement on the field; games under a roof are left out of the weather rows.${K.weather_missing_since_2020 > 0.02 ? ` Weather is missing for ${pct(K.weather_missing_since_2020)} of outdoor games since 2020.` : ''} Eras with fewer than 30 games are left out of the table.</p>
${viewData(['Situation', 'Era', 'Games', 'Share', 'Likely range'], rows.flatMap(r => [[r.situation, 'All', r.games, pct(r.share, 1), `${pct(r.lo, 1)} to ${pct(r.hi, 1)}`], ...r.by_era.map(e => [r.situation, e.era, e.games, pct(e.share, 1), `${pct(e.lo, 1)} to ${pct(e.hi, 1)}`])]))}
<h2>Right on average, off in any one game</h2>
<p>The closing spread misses the final margin by ${fmt(K.spread_miss, 1)} points on average, and the total misses the combined score by ${fmt(K.total_miss, 1)}. ${pct(K.margin_3)} of games end with a 3-point margin and ${pct(K.margin_7)} with 7, which is why those numbers matter so much in spreads.</p>
<p class="src">Lines from the nflverse schedule file. We never publish a line for an upcoming game.</p>`;
  return { path: '/market/', title: 'What NFL betting lines get right', body,
    description: `How NFL point spreads and totals did across ${fmt(K.games)} games since ${K.from}: home teams, underdogs, night games, wind and cold.` };
}

// ------------------------------------------------------------------ refs

const pval = v => (v < 0.001 ? 'under 0.1%' : pct(v, 1));

export function refs(d) {
  const R = d.refs, T = teamIndex(d), m = d.meta, t = R.tests;
  const seasonKey = String(m.last_full_season), crews = R.crews[seasonKey] || [];
  const lo = crews[0], hi = crews[crews.length - 1];
  const S = R.swings;
  const body = `
<div class="kicker">Referees</div>
<h1>Referee crews call games differently. We found no lasting lean toward home teams.</h1>
<p class="lede">Each of the league's ${t.flags.crews} crews works about 16 games a season. In ${seasonKey}, crews ranged from ${fmt(lo.flags, 1)} to ${fmt(hi.flags, 1)} accepted flags a game. We show them as letters, re-assigned each season from fewest to most flags, because the point is the pattern, not the person.</p>
${bars(crews.map(c => ({ label: `Crew ${c.crew}`, value: c.flags, cls: 'neg', tip: `Crew ${c.crew}: ${c.flags} flags a game over ${c.games} games; holding ${c.holding}, roughing the passer ${c.roughing_passer}` })), { xLabel: `Accepted flags per game, ${seasonKey}`, fmt: v => v.toFixed(1) })}
<h2>What's real and what's noise</h2>
<p class="how">Crews are grouped by the referee named in the NFL's official game reports (via nflverse; the rest of a crew can change). We shuffled the referee names across games ${fmt(1000)} times and checked how often chance alone spreads crews out as much as the real ones (${R.window[0]} to ${R.window[1]}). A small share means the differences are real.</p>
${table(['What we checked', 'Real spread between crews', 'Spread by chance', 'Chance alone gets there'], [
    ['Holding flags per game', t.hold.spread.toFixed(2), t.hold.chance_spread.toFixed(2), pval(t.hold.p)],
    ['Roughing the passer per game', t.rtp.spread.toFixed(2), t.rtp.chance_spread.toFixed(2), pval(t.rtp.p)],
    ['All flags per game', t.flags.spread.toFixed(2), t.flags.chance_spread.toFixed(2), pval(t.flags.p)],
    ['Pass interference per game', t.dpi.spread.toFixed(2), t.dpi.chance_spread.toFixed(2), pval(t.dpi.p)],
    ['Home minus away flags', t.hdiff.spread.toFixed(2), t.hdiff.chance_spread.toFixed(2), pval(t.hdiff.p)],
    ['Home team win rate', t.homewin.spread.toFixed(3), t.homewin.chance_spread.toFixed(3), pval(t.homewin.p)]])}
<p>Crews really differ on holding and roughing the passer, and a crew's flag rate one season predicts the next (${R.persist.flags.toFixed(2)}). But we found no clear sign that crews differ in the gap between home and away flags, and a crew's home lean in flags one season predicts nothing the next (${R.persist.home_lean.toFixed(2)}). Home teams' win rate looks a bit more spread out by crew than chance in these four seasons, but not by enough once you account for testing six things at once, and it doesn't hold up: a crew's home win rate one season barely predicts the next (${R.persist.home_win.toFixed(2)}), so we don't read it as a lean. Home teams drew ${pct(R.home_flag_share[seasonKey], 1)} of flags in ${seasonKey}.</p>
<h2>Flags with the biggest win-chance swings</h2>
<p>Counting flagged plays that were wiped out or stopped before the snap, so nothing else happened on the play: since ${S.from}, ${S.games_20} of ${fmt(S.games)} regular-season games (about 1 in ${Math.round(S.games / S.games_20)}) had a flagged play that moved a team's chance of winning by 20 percentage points or more. Of the ${S.flags_10} flagged plays that moved it by 10 or more, ${S.flags_10_pi} were defensive pass interference${S.flags_10_multi ? `, and ${S.flags_10_multi} had more than one penalty enforced` : ''}.</p>
${table(['Game', 'When', 'Flag on', 'Penalty', 'Change in home team\'s chance to win (percentage points)'], S.top.map(f => [`${f.season} Week ${f.week}: ${esc(nick(T, f.away))} at ${esc(nick(T, f.home))}`, `${f.qtr > 4 ? 'OT' : `Q${f.qtr}`} ${f.time}`, esc(nick(T, f.team)), esc(f.penalty), signed(f.swing * 100, 0) + ' points']))}
<p class="dim">The data shows calls that were made, not missed calls, and it can't say whether a call was right. A big swing means a costly flag, not a wrong one.</p>
<p class="src">Referee assignments and penalties: nflverse schedules and play-by-play. Win probability: the nflverse model.</p>`;
  return { path: '/refs/', title: 'NFL referee crews and the flags with the biggest swings', body,
    description: 'How NFL referee crews differ in flags called, whether any lean toward home teams, and the single flags with the biggest win-chance swings since 2015.' };
}

// ------------------------------------------------------------------ team

export function team(d, code, gd) {
  const T = teamIndex(d), t = T[code], m = d.meta;
  const s = d.teams.standings.find(x => x.team === code);
  const gs = d.games.filter(g => g.type === 'REG' && (g.home === code || g.away === code));
  const sim = d.sim && d.sim.teams[code];
  const elo = d.model.elo[code], rank = [...d.teams.list].sort((a, b) => d.model.elo[b.team] - d.model.elo[a.team]).findIndex(x => x.team === code) + 1;
  const nextG = gs.find(g => g.home_score == null);
  const rows = gs.map(g => {
    const home = g.home === code, opp = home ? g.away : g.home, pWin = home ? g.p_home : 1 - g.p_home;
    const done = g.home_score != null;
    const us = home ? g.home_score : g.away_score, them = home ? g.away_score : g.home_score;
    const res = done ? `${us > them ? 'W' : us < them ? 'L' : 'T'} ${us}-${them}` : '';
    return [g.week, `${home ? 'vs' : 'at'} <a href="${hrefTeam(opp)}">${esc(nick(T, opp))}</a>`, done ? res : `<span class="dim">${esc(shortDate(g.day))}</span>`, prob(pWin),
      done ? `<button class="wpbtn" type="button" data-game="${g.game_id}" data-home="${g.home}" data-away="${g.away}">Where it turned</button>` : ''];
  });
  const over = s ? s.over : 0, prof = profileSections(d, code, gd);
  const body = `
${(() => { const g = gdTeam(gd, code); return `<section class="bleed teamtop"${g && g.c1 ? ` style="background:linear-gradient(100deg,color-mix(in srgb,${esc(g.c1)} 75%,#050806),color-mix(in srgb,${esc(g.c1)} 35%,#050806) 70%);border-bottom:5px solid ${esc(g.c2)}"` : ''}><div class="wrap">
<div class="kicker" style="color:#fff">${m.season} season · ${asOf(m)}</div>
<div class="teamhead">${badge(g)}<h1>${esc(t.name)}</h1></div>${g ? `<p style="color:rgba(255,255,255,.9)">Our ratings: overall <b>${g.ovr}</b> · offense ${g.off} · defense ${g.def}. <a href="/odds/?h=${code}" style="color:#fff">Put them in a matchup →</a></p>` : ''}
</div></section>`; })()}
${s ? `<p class="lede">${rec(s)}. Their points (${s.pf} scored, ${s.pa} allowed) predict about ${fmt(s.expected_wins, 1)} wins, so they have ${Math.abs(over) < 0.5 ? 'won about as many as their scoring suggests' : `won ${fmt(Math.abs(over), 1)} ${over > 0 ? 'more' : 'fewer'} than their scoring suggests`}. In one-score games they are ${s.close_w}-${s.close_l}${s.close_t ? `-${s.close_t}` : ''}.</p>` : ''}
<div class="grid3">
<div class="card"><div class="stat ${over >= 0 ? 'pos' : 'neg'}">${s ? signed(over) : ''}</div><p>Wins above or below what scoring predicts</p></div>
<div class="card"><div class="stat">#${rank}</div><p>Power rating (Elo ${fmt(elo)}). Offense ranks #${s ? s.off_epa_rank : ''}, defense #${s ? s.def_epa_rank : ''} in points added per play.</p></div>
${sim ? `<div class="card"><div class="stat">${sim.playoffs > 0.995 ? '>99%' : sim.playoffs < 0.005 ? '<1%' : prob(sim.playoffs)}</div><p>Chance to make the playoffs. Projected ${fmt(sim.mean_wins, 1)} wins. <a href="/odds/">All playoff odds →</a></p></div>` : ''}
</div>
${nextG ? `<p>Next: ${nextG.home === code ? 'vs' : 'at'} ${esc(teamName(T, nextG.home === code ? nextG.away : nextG.home))}, ${esc(shortDate(nextG.day))}. Our model gives the ${esc(t.nickname)} ${prob(nextG.home === code ? nextG.p_home : 1 - nextG.p_home)}.</p>` : ''}
${s ? `<p>Turnover margin ${s.to_margin > 0 ? '+' : ''}${s.to_margin}${s.fum_rec != null ? `; they have recovered ${pct(s.fum_rec)} of fumbles on running and passing plays in their games` : ''}. Those two numbers <a href="/lucky/">barely carry over</a> from one half of a season to the next.</p>` : ''}
${prof.toc}
${prof.body}
<h2 id="games">Games</h2>
${table(['Week', 'Opponent', 'Result', `${esc(T[code].nickname)}' chance before kickoff`, ''], rows)}
<div id="wp" class="card wpbox" hidden data-team="${code}"></div>
<p class="src">Chance before kickoff: our model's number before kickoff (for past games, from ratings as they stood then). Win probability inside games: the nflverse model.</p>`;
  return { path: hrefTeam(code), title: `${t.name}: record vs scoring, playoff odds`, body,
    description: s ? `${t.name} are ${rec(s)} in ${m.season}, ${signed(over)} wins vs what their scoring predicts. Playoff odds, game-by-game win chances and where each game turned.` : t.name };
}

// ----------------------------------------------------------------- about

export function about(d) {
  const m = d.meta;
  const body = `
<h1>How this site works</h1>
<p class="lede">${SITE.name} checks football's favorite stories against the data: which records are real, which stats repeat, who adds the most value, and how good a simple model can be. It runs by itself: once a day it downloads the latest data, recomputes everything, checks it, and only then publishes.</p>
<h2>Data</h2>
<p>Play-by-play (${d.coverage ? `${fmt(d.coverage.with_pbp)} of ${fmt(d.coverage.finals)} finished games since ${m.first_season}; the rest have scores only` : `since ${m.first_season}`}), schedules, scores and player IDs come from <a href="https://github.com/nflverse/nflverse-data">nflverse</a> (CC BY 4.0). Play-type charting (play action, screens, RPOs, motion, blitzes) is from FTN Data via nflverse (CC BY-SA 4.0); the tendency numbers we publish from it are shared under the same license. Referee assignments are from the NFL's official game reports, via nflverse. Kickoff weather is the hourly reading for each stadium's area from <a href="https://open-meteo.com/">Open-Meteo.com</a> (CC BY 4.0, ERA5 reanalysis), not a measurement on the field. Expected points (EPA) and in-game win probability are the nflverse models. We are not affiliated with the NFL or any team.${LOGOS ? ' Team logos are loaded from ESPN\'s public image server and belong to their owners; we show them only to identify teams.' : ''}</p>
<h2>Eras</h2>
<p>Most tests on this site are checked era by era, because rules and the game changed (where an era is too small or a test is pooled, the page says so):</p>
${table(['Era', 'Seasons', 'What changed'], m.eras.map(e => [esc(e.name), (e.from === Math.min(e.to, m.season) ? `${e.from}` : `${e.from} to ${Math.min(e.to, m.season)}`), esc(e.note)]))}
<h2>The model</h2>
<p>An Elo rating (each game moves both teams' ratings by how much the result surprised it, more for bigger wins; a third of the way back to average each off-season) blended with each team's recent expected points added per play, offense minus defense, plus a small adjustment for rest. The blend is refit every season using only earlier seasons. It is graded in public on <a href="/scorecard/">our record</a>.${d.scorecard.market ? ' The betting market does better.' : ' ' + "We don't compare with betting lines: the free historical lines we found have no documented source, so we left them out."}</p>
<h2>Checks before anything publishes</h2>
<p>Final scores in the play-by-play must match the schedule file for every game. Standings must balance (wins equal losses). The model's long-run accuracy and calibration must stay in a plausible range. Simulated playoff spots must add up to 7 per conference. Fixed sentences on the site that depend on the data are re-tested on every update, and nothing publishes if one no longer holds. If any check fails, the last good version stays up.</p>
<h2>Limits</h2>
<p>Expected points credit passers, runners and receivers, not linemen or most defenders. "Close game" means decided by 8 points or less. Simulated playoff odds use simplified tiebreakers. Weather is the area reading at kickoff, not on the field, and covers only games we could match to a stadium. Nothing here is betting advice.</p>
<p class="src">Code and the derived data: <a href="${SITE.repo}">${SITE.repo.replace('https://', '')}</a>. Questions or corrections: <a href="mailto:${SITE.contact}">${SITE.contact}</a>. We count visits with Cloudflare Web Analytics, which sets no cookies.</p>`;
  return { path: '/about/', title: 'How it works', body, description: `How ${SITE.name} gets its NFL data, what it tests, and the checks that run before every update.` };
}

export function coach(d, gd) {
  const m = d.meta, n = gd && gd.coach ? gd.coach.length : 0;
  const body = `
<div class="kicker">You're the coach · ${m.season} season</div>
<h1>Fourth down. Your call.</h1>
<p class="lede">Real fourth downs from this season, with what the coach could see: score, clock, timeouts, the drive, the kicker. Make the call, then see how each option has gone in similar spots since ${gd ? gd.coach_from : 2018}.</p>
${n ? `<div class="coach"><div class="card" id="sit"><p class="loading">Loading situations…</p></div><div class="card" id="res"><h3>Make your call</h3><p class="dim">Results show here.</p></div></div>` : '<p class="dim">No fourth downs to play yet this season.</p>'}
<p class="how">How it's graded: we find every fourth down since ${gd ? gd.coach_from : 2018} with the same yards to go (within a yard beyond 2 yards), field position within 6 yards, win chance within 12 points, the same score situation, and in the 4th quarter within 3 minutes on the clock, then compare the average change in win chance after each call. An option needs at least 40 similar plays to be shown, and a spot is graded only when every realistic option has that many. When the top two calls are within the range chance could produce, we say it's too close and don't score it. Coaches choose when to go for it, so the "go" numbers include some well-picked spots. We start in ${gd ? gd.coach_from : 2018} because teams began going for it far more often around then, so older seasons describe a different kind of decision.</p>
<p class="src">Win chance and expected points are the nflverse models; field goal rates are what kickers made from the same distance (within 2 yards) on fourth down, ${gd ? gd.coach_from : 2018} through last season. Situations are picked from this season's games: the ones history can grade first, then close calls.</p>`;
  return { path: '/coach/', title: "You're the coach: NFL fourth downs, your call", body,
    description: 'Call real NFL fourth downs from this season, then see how going for it, punting and kicking have gone in similar spots since 2018.' };
}

export function race(d, gd) {
  const m = d.meta, left = gd ? gd.games.filter(g => g[3] == null).length : 0;
  const body = `
<div class="kicker">Playoff race · ${m.season} season</div>
<h1>You pick the winners</h1>
<p class="lede">Tap the winner of any remaining game, or leave it to our model. Every tap replays the rest of the season 2,000 times.</p>
${left ? `<div class="ctrl"><span class="seg" role="group" aria-label="Conference"><button type="button" id="cA" aria-pressed="true">AFC</button><button type="button" id="cN" aria-pressed="false">NFC</button></span><button class="btn" id="reset" type="button">Reset picks</button></div>
<div class="race"><div id="picks"><p class="loading">Loading games…</p></div><div><div class="scroll"><table><thead><tr><th>Team</th><th>Now</th><th>Projected wins</th><th>Playoffs</th><th>Division</th></tr></thead><tbody id="odds"></tbody></table></div>
<p class="dim sm">Ties in the standings go to head-to-head, then division record (division titles) or conference record (wild cards), then a coin flip; a wild-card tie of three or more uses head-to-head only when one team beat all the others. The league has more tiebreakers after those. Team strength is held fixed, so very high and very low odds are a little too confident. The odds on <a href="/odds/">Matchup</a> come from ${d.sim ? fmt(d.sim.sims) : 'more'} runs with no picks.</p></div></div>` : '<p class="dim">The regular season is over. Playoff odds come back next season.</p>'}
<p class="src">Win chances for each game come from our model (<a href="/scorecard/">our record</a>). For fun, not betting advice.</p>`;
  return { path: '/race/', title: 'NFL playoff race: you pick the winners', body,
    description: `Pick the winner of any remaining ${m.season} NFL game and watch every team's playoff and division chances change.` };
}

export function allPages(d, gd) {
  const out = [home(d, gd), odds(d), coach(d, gd), race(d, gd), scorecard(d), lucky(d), players(d), tendencies(d), myths(d), market(d), refs(d), about(d)].filter(Boolean);
  for (const t of d.teams.list) out.push(team(d, t.team, gd));
  return out;
}
