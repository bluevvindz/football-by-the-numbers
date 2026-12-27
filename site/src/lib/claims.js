// Claim guards. Every fixed sentence on the site that depends on the data is quoted here with a test.
// The build fails if a quote is missing from its page (someone reworded it) or its test no longer holds.
const by = (arr, k, v) => arr.find(x => x[k] === v);
const stat = (d, label) => by(d.luck.stats, 'label', label).repeat;

export const CLAIMS = [
  { id: 'close-games-dont-last', page: '/', quote: "Does it last? Teams that win most of their close games don't keep doing it.",
    test: d => { const L = d.luck.close.lucky; return [L.team_seasons >= 40 && L.by_era.length >= 3 && L.by_era.every(e => e.n >= 8) && L.close_pct_next < 0.6 && L.win_next < L.win - 0.05 && L.by_era.every(e => e.close_pct_next < 0.62 && e.win_change < 0),
      `lucky n ${L.team_seasons}, close next ${L.close_pct_next}, win ${L.win} -> ${L.win_next}`]; } },
  { id: 'market-better-h1', page: '/scorecard/', quote: 'How good is our model? Worse than the betting market.', optional: true,
    test: d => { const o = d.scorecard.overall; return [o.model.games === o.market.games && o.model.brier_games === o.market.brier_games && o.model.accuracy < o.market.accuracy && o.model.brier > o.market.brier, `${o.model.accuracy} vs ${o.market.accuracy}`]; } },
  { id: 'market-better-home', page: '/', quote: 'The betting market does better', optional: true,
    test: d => { const o = d.scorecard.overall; return [o.model.accuracy < o.market.accuracy && o.model.brier > o.market.brier, '']; } },
  { id: 'market-better-odds', page: '/odds/', quote: 'the betting market predicts games better than this model does', optional: true,
    test: d => { const o = d.scorecard.overall; return [o.model.accuracy < o.market.accuracy && o.model.brier > o.market.brier, '']; } },
  { id: 'market-every-era', page: '/scorecard/', quote: 'The market beat us in every era, on both winners picked and the Brier score.', optional: true,
    test: d => { const E = d.scorecard.by_era; return [E.length === d.meta.eras.length && E.every(e => e.model.games === e.market.games && e.model.games > 0 && e.market.accuracy > e.model.accuracy && e.market.brier < e.model.brier), JSON.stringify(E.map(e => [e.era, e.model.accuracy, e.market.accuracy]))]; } },
  { id: 'efficiency-vs-luck', page: '/lucky/', quote: "Efficiency carries over. Close-game records, fumble recoveries and turnover margin mostly don't.",
    test: d => { const eff = stat(d, 'Offense: points added per play').all, cg = stat(d, 'Record in one-score games').all, fr = stat(d, 'Share of fumbles recovered').all, to = stat(d, 'Turnover margin').all;
      return [d.luck.halves.team_seasons >= 300 && eff >= 0.4 && Math.max(Math.abs(cg), Math.abs(fr), Math.abs(to)) < 0.25, `eff ${eff}, close ${cg}, fum ${fr}, to ${to}`]; } },
  { id: 'same-every-era', page: '/lucky/', quote: 'The pattern is the same in every era with enough teams to check',
    test: d => { const eras = Object.keys(stat(d, 'Offense: points added per play')).filter(k => k !== 'all');
      const big = d.meta.eras.filter(e => e.to - e.from >= 3 && e.from <= d.meta.last_full_season).map(e => e.name);
      const ok = big.length >= 2 && big.every(n => eras.includes(n)) && eras.every(e => stat(d, 'Offense: points added per play')[e] > 0.3 && ['Record in one-score games', 'Share of fumbles recovered', 'Turnover margin'].every(l => Math.abs(stat(d, l)[e]) < 0.3));
      return [ok, eras.join(',')]; } },
  { id: 'close-snaps-back', page: '/lucky/', quote: 'But the close-game record itself snaps back to about half',
    test: d => { const c = d.luck.close; return [[c.lucky, c.unlucky].every(g => g.team_seasons >= 30 && g.close_pct_next > 0.42 && g.close_pct_next < 0.58 && g.by_era.every(e => e.close_pct_next > 0.35 && e.close_pct_next < 0.65)), `${c.lucky.close_pct_next} / ${c.unlucky.close_pct_next}`]; } },
  { id: 'quarters-no-repeat', page: '/lucky/', quote: "Being a strong finisher or a slow starter doesn't repeat.",
    test: d => { const Q = d.quarters; return [Q.by_era.length >= 2 && Math.abs(Q.relative.Q4) < 0.1 && Math.abs(Q.relative.Q1) < 0.1 && Q.by_era.every(e => Math.abs(e.closer) < 0.12 && Math.abs(e.slow_start) < 0.12), JSON.stringify(Q.relative)]; } },
  { id: 'quarters-little', page: '/lucky/', quote: 'carries over only a little',
    test: d => [Math.max(...Object.values(d.quarters.raw).map(Math.abs)) < 0.35, JSON.stringify(d.quarters.raw)] },
  { id: 'quarters-zero', page: '/lucky/', quote: 'Both are about zero',
    test: d => [Math.abs(d.quarters.relative.Q4) < 0.1 && Math.abs(d.quarters.relative.Q1) < 0.1, ''] },
  { id: 'clutch-myth', page: '/myths/', quote: "Doesn't repeat. Being better in the 4th quarter",
    test: d => [Math.abs(d.quarters.relative.Q4) < 0.1, ''] },
  { id: 'rb-age', page: '/players/', quote: 'From about 26, workload falls each year.',
    test: d => { const a = d.players.rb_age.filter(x => x.age >= 26 && x.players >= 20); const ages = a.map(x => x.age);
      return [ages[0] === 26 && ages.every((x, i) => !i || x === ages[i - 1] + 1) && a.length >= 4 && a.every(x => x.carries_change < 0), JSON.stringify(a.map(x => [x.age, x.carries_change]))]; } },
  { id: 'rb-age-eff', page: '/players/', quote: 'Efficiency per carry changes much less',
    test: d => { const a = d.players.rb_age.filter(x => x.age >= 26); return [a.length >= 4 && a.every(x => Math.abs(x.per_carry_change) < 0.08), JSON.stringify(a.map(x => x.per_carry_change))]; } },
  { id: 'fourth-conv', page: '/myths/', quote: 'and still converted about as often',
    test: d => { const f = d.myths.fourth_down; return [f.length >= 3 && f[f.length - 1].go_rate > f[0].go_rate && Math.abs(f[0].conv - f[f.length - 1].conv) < 0.06 && f[0].go_n >= 100 && f[f.length - 1].go_n >= 100, `${f[0].conv} vs ${f[f.length - 1].conv}`]; } },
  { id: 'home-shrunk', page: '/myths/', quote: "It's smaller than it used to be.",
    test: d => { const hw = d.trends.filter(r => r.home_win != null && r.season <= d.meta.last_full_season);
      const pre = hw.filter(r => r.season <= 2018), post = hw.filter(r => r.season >= 2019 && r.season !== 2020);
      const m = (a, k) => a.reduce((s, r) => s + r[k], 0) / a.length;
      return [m(post, 'home_margin') < m(pre, 'home_margin') - 0.5 && m(post, 'home_win') < m(pre, 'home_win') - 0.02 && post.length >= 5,
        `margin ${m(pre, 'home_margin').toFixed(2)} -> ${m(post, 'home_margin').toFixed(2)}, win ${m(pre, 'home_win').toFixed(3)} -> ${m(post, 'home_win').toFixed(3)}`]; } },
  { id: 'home-before-fans', page: '/myths/', quote: 'The drop showed up in 2019',
    test: d => { const hw = d.trends.filter(r => r.home_win != null && r.season <= 2018); const a = hw.reduce((s, r) => s + r.home_win, 0) / hw.length;
      return [by(d.trends, 'season', 2019).home_win < a - 0.03, ''] ; } },
  { id: 'refs-h1', page: '/refs/', quote: 'Referee crews call games differently. We found no lasting lean toward home teams.',
    test: d => { const R = d.refs; return [R.tests.hold.crews >= 10 && R.persist.pairs >= 50 && R.tests.hold.p < 0.01 && R.tests.hdiff.p > 0.05 && Math.abs(R.persist.home_lean) < 0.2 && Math.abs(R.persist.home_win) < 0.2, JSON.stringify(R.persist)]; } },
  { id: 'refs-differ', page: '/refs/', quote: 'Crews really differ on holding and roughing the passer, and a crew\'s flag rate one season predicts the next',
    test: d => { const R = d.refs; return [R.tests.hold.p < 0.01 && R.tests.rtp.p < 0.01 && R.persist.flags > 0.2, ''] ; } },
  { id: 'refs-home-chance', page: '/refs/', quote: 'we found no clear sign that crews differ in the gap between home and away flags',
    test: d => [d.refs.tests.hdiff.p > 0.1, String(d.refs.tests.hdiff.p)] },
  { id: 'refs-homewin', page: '/refs/', quote: "Home teams' win rate looks a bit more spread out by crew than chance in these four seasons, but not by enough once you account for testing six things at once",
    test: d => { const p = d.refs.tests.homewin.p; return [p < 0.1 && p > 0.05 / 6 && Math.abs(d.refs.persist.home_win) < 0.2, String(p)]; } },
  { id: 'calibration', page: '/scorecard/', quote: 'Both stay close to the line. Ours runs a few points high in the middle', optional: true,
    test: d => { const big = d.scorecard.calibration.filter(b => b.games >= 20), mk = d.scorecard.calibration_market.filter(b => b.games >= 20);
      const tol = b => Math.max(0.07, 2.5 * Math.sqrt(0.25 / b.games));   // small bins get a wider allowance for chance
      const ok = [...big, ...mk].every(b => Math.abs(b.predicted - b.actual) <= tol(b)) && big.filter(b => b.games >= 300 && b.predicted > 0.5 && b.predicted < 0.75).some(b => b.predicted - b.actual > 0.01);
      return [ok, JSON.stringify(big.map(b => [b.games, b.predicted, b.actual]))]; } },
  { id: 'rec-coverage', page: '/players/', quote: "the play-by-play doesn't name the receiver on incomplete passes", optional: true,
    test: d => { const P = d.players, x = P.rec_excluded || []; return [x.length > 0 && x[x.length - 1] - x[0] === x.length - 1 && P.rec_coverage_min >= 0.8, `${x.join(',')} min ${P.rec_coverage_min}`]; } },
  { id: 'players-repeat', page: '/players/', quote: "Quarterbacks' efficiency carries over the most and running backs' the least in every period with 40 or more player pairs in each group",
    test: d => { const R = Object.fromEntries(d.players.repeat.map(x => [x.role, x]));
      const eras = d.meta.eras.map(e => e.name).filter(n => ['QB', 'RB', 'REC'].every(k => (R[k].by_era.find(e => e.era === n) || {}).pairs >= 40));
      const ok = eras.length >= 3 && eras.every(n => { const g = k => R[k].by_era.find(e => e.era === n).r; return g('QB') > g('REC') && g('REC') > g('RB'); })
        && d.players.repeat.every(x => x.r_new_team != null && x.r_new_team < x.r_same_team - 0.15);
      return [ok, JSON.stringify(d.players.repeat.map(x => [x.role, x.by_era.map(e => [e.pairs, e.r])]))]; } },
  { id: 'fourth-down', page: '/myths/', quote: 'Not on fourth and short near midfield: in every era, teams that went for it gained more expected points than teams that kicked.',
    test: d => { const f = d.myths.fourth_down; return [f.length === d.meta.eras.length && f.every(e => e.go_epa > e.kick_epa && e.go_n >= 50 && e.kick_n >= 30), JSON.stringify(f.map(e => [e.go_n, e.kick_n]))]; } },
  { id: 'cold-dome', page: '/myths/', quote: 'No steady pattern. The estimate changed sign between eras, with wide uncertainty.', optional: true,
    test: d => { const c = d.myths.cold, e = c.by_era; return [e.length >= 2 && e.some(x => x.gap_vs_spread > 0) && e.some(x => x.gap_vs_spread < 0) && e.every(x => x.gap_se && x.gap_se > 1.5) && Math.abs(c.gap_vs_spread) < 2 * c.gap_se, JSON.stringify(e.map(x => [x.gap_vs_spread, x.gap_se]))]; } },
  { id: 'cold-nothing', page: '/myths/', quote: "so we can't tell it from zero. With only a few dozen games per era", optional: true,
    test: d => { const c = d.myths.cold; return [Math.abs(c.gap_vs_spread) < 2 * c.gap_se && c.by_era.every(e => e.dome_visitors.games < 100), ''] ; } },
  { id: 'thursday', page: '/myths/', quote: 'A bit more often, but not clearly more than chance.',
    test: d => { const t = d.myths.thursday, n = t.thursday.games, diff = t.thursday.home_win - t.other.home_win, se = Math.sqrt(t.thursday.home_win * (1 - t.thursday.home_win) / n + t.other.home_win * (1 - t.other.home_win) / t.other.games);
      return [t.by_era.length >= 2 && diff > 0 && diff < 2 * se && t.by_era.every(e => e.thursday.home_win > e.other.home_win), `${diff.toFixed(3)} vs 2se ${(2 * se).toFixed(3)}`]; } },
  { id: 'thursday-chance', page: '/myths/', quote: 'wider than the gap.',
    test: d => { const t = d.myths.thursday, se = Math.sqrt(t.thursday.home_win * (1 - t.thursday.home_win) / t.thursday.games + t.other.home_win * (1 - t.other.home_win) / t.other.games);
      return [t.thursday.games >= 100 && t.thursday.home_win - t.other.home_win < 2 * se, ''] ; } },
  { id: 'rest', page: '/myths/', quote: 'Rested home teams won by more on average, but not in every era',
    test: d => { const r = d.myths.rest, e = r.by_era, k = e.filter(x => x.home_4plus_more.home_margin > x.equal.home_margin).length;
      return [e.length >= 2 && r.home_4plus_more.home_margin > r.equal.home_margin && k < e.length, `${k} of ${e.length}`]; } },
  { id: 'odds-home-high', page: '/odds/', quote: "so the model's home edge runs",
    test: d => { const M = d.model, pe = 1 / (1 + 10 ** (-M.hfa_elo / 400)), p = 1 / (1 + Math.exp(-(M.coef.home + M.coef.logit_elo * Math.log(pe / (1 - pe)))));
      const recent = d.trends.filter(r => r.home_win != null && r.season >= 2019 && r.season !== 2020 && r.season <= d.meta.last_full_season); const w = recent.reduce((s, r) => s + r.home_win, 0) / recent.length;
      return [recent.length >= 3 && p > w, `${p.toFixed(3)} vs ${w.toFixed(3)}`]; } },
  { id: 'refs-swing-dpi', page: '/refs/', quote: 'were defensive pass interference',
    test: d => { const S = d.refs.swings; return [S.games_20 > 0 && S.games_20 <= S.games && S.flags_10_pi <= S.flags_10 && S.flags_10_pi > S.flags_10 / 3, ''] ; } },
  { id: 'team-weak-carry', page: '/teams/', has: 'id="ranks"', quote: 'they say little about the games to come: tap one to see how weakly it carries over',
    test: d => { const x = d.profiles.stats.filter(s => s.group === 'Bounces'), worst = Math.max(...x.flatMap(s => [s.carry.all, ...Object.values(s.carry.by_era)].map(Math.abs)));
      return [x.length === 3 && worst < 0.25, `largest carry-over ${worst}`]; } },
  { id: 'team-efficient-wins', page: '/teams/', has: 'id="outplayed"', quote: 'The team that gained more expected points per play has won',
    test: d => { const e = d.profiles.efficient_wins; return [e.games > 5000 && e.share > 0.75 && e.share < 0.95, `${e.share} of ${e.games}`]; } },
  { id: 'team-ranks', page: '/teams/', has: 'id="ranks"', quote: "and the whole league's ranking",
    test: d => { const bad = d.profiles.stats.filter(s => { const r = Object.values(s.values).map(v => v[1]); return r.length > 32 || (r.length && (Math.min(...r) !== 1 || Math.max(...r) > r.length)); }); return [!bad.length, bad.map(s => s.key).join(', ')]; } },
  { id: 'team-luck-stats', page: '/teams/', quote: 'barely carry over</a> from one half of a season to the next',
    test: d => [d.teams.standings.length === 32 && Math.abs(stat(d, 'Turnover margin').all) < 0.25 && Math.abs(stat(d, 'Share of fumbles recovered').all) < 0.1, ''] },
];

// A quote must appear on its page (or, for /teams/, on every team page, or every one with the section named in `has`).
export function runClaims(d, pages) {
  const text = p => p.body.replace(/\s+/g, ' ');
  return CLAIMS.map(c => {
    const all = c.page === '/teams/' ? pages.filter(p => p.path.startsWith('/teams/')) : pages.filter(p => p.path === c.page);
    // `has`: only pages that carry that section (a team that hasn't played yet has no profile)
    const targets = c.has ? all.filter(p => p.body.includes(c.has)) : all;
    if (c.has && !targets.length) return { ...c, ok: true, why: 'section not shown yet' };
    const present = targets.length > 0 && targets.every(p => text(p).includes(c.quote));
    if (!present && !c.optional) return { ...c, ok: false, why: 'quote not found on page (reworded? update the quote here)' };
    if (!present) return { ...c, ok: true, why: 'optional sentence not shown' };
    let ok, why;
    try { [ok, why] = c.test(d); } catch (e) { ok = false; why = `test error: ${e.message}`; }
    return { ...c, ok: Boolean(ok), why };
  });
}
