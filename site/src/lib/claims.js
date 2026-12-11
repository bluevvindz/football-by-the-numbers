// Claim guards. Every fixed sentence on the site that depends on the data is quoted here with a test.
// The build fails if a quote is missing from its page (someone reworded it) or its test no longer holds.
const by = (arr, k, v) => arr.find(x => x[k] === v);
const stat = (d, label) => by(d.luck.stats, 'label', label).repeat;

export const CLAIMS = [
  { id: 'close-games-dont-last', page: '/', quote: "Does it last? Teams that win most of their close games don't keep doing it.",
    test: d => { const L = d.luck.close.lucky; return [L.close_pct_next < 0.6 && L.win_next < L.win - 0.05 && L.by_era.every(e => e.close_pct_next < 0.62 && e.win_change < 0),
      `lucky close next ${L.close_pct_next}, win ${L.win} -> ${L.win_next}`]; } },
  { id: 'market-better-h1', page: '/scorecard/', quote: 'How good is our model? Worse than the betting market.',
    test: d => { const o = d.scorecard.overall; return [o.model.accuracy < o.market.accuracy && o.model.brier > o.market.brier, `${o.model.accuracy} vs ${o.market.accuracy}`]; } },
  { id: 'market-better-home', page: '/', quote: 'The betting market does better', optional: true,
    test: d => { const o = d.scorecard.overall; return [o.model.accuracy < o.market.accuracy, '']; } },
  { id: 'market-better-odds', page: '/odds/', quote: 'the betting market predicts games better than this model does',
    test: d => { const o = d.scorecard.overall; return [o.model.accuracy < o.market.accuracy, '']; } },
  { id: 'market-every-era', page: '/scorecard/', quote: 'The market beat us in every era.',
    test: d => [d.scorecard.by_era.every(e => e.market.accuracy > e.model.accuracy), JSON.stringify(d.scorecard.by_era.map(e => [e.era, e.model.accuracy, e.market.accuracy]))] },
  { id: 'efficiency-vs-luck', page: '/lucky/', quote: "Efficiency carries over. Close-game records, fumble recoveries and turnover margin mostly don't.",
    test: d => { const eff = stat(d, 'Offense: points added per play').all, cg = stat(d, 'Record in one-score games').all, fr = stat(d, 'Share of fumbles recovered').all, to = stat(d, 'Turnover margin').all;
      return [eff >= 0.4 && Math.max(cg, fr, to) < 0.25, `eff ${eff}, close ${cg}, fum ${fr}, to ${to}`]; } },
  { id: 'same-every-era', page: '/lucky/', quote: 'The pattern is the same in every era we checked',
    test: d => { const eras = Object.keys(stat(d, 'Offense: points added per play')).filter(k => k !== 'all');
      const ok = eras.every(e => stat(d, 'Offense: points added per play')[e] > 0.3 && ['Record in one-score games', 'Share of fumbles recovered', 'Turnover margin'].every(l => stat(d, l)[e] < 0.3));
      return [ok, eras.join(',')]; } },
  { id: 'close-snaps-back', page: '/lucky/', quote: 'But the close-game record itself snaps back to about half',
    test: d => { const c = d.luck.close; return [[c.lucky, c.unlucky].every(g => g.close_pct_next > 0.42 && g.close_pct_next < 0.58), `${c.lucky.close_pct_next} / ${c.unlucky.close_pct_next}`]; } },
  { id: 'quarters-no-repeat', page: '/lucky/', quote: "Being a strong finisher or a slow starter doesn't repeat.",
    test: d => { const Q = d.quarters; return [Math.abs(Q.relative.Q4) < 0.1 && Math.abs(Q.relative.Q1) < 0.1 && Q.by_era.every(e => Math.abs(e.closer) < 0.12 && Math.abs(e.slow_start) < 0.12), JSON.stringify(Q.relative)]; } },
  { id: 'quarters-little', page: '/lucky/', quote: 'carries over only a little',
    test: d => [Math.max(...Object.values(d.quarters.raw)) < 0.35, JSON.stringify(d.quarters.raw)] },
  { id: 'quarters-zero', page: '/lucky/', quote: 'Both are about zero',
    test: d => [Math.abs(d.quarters.relative.Q4) < 0.1 && Math.abs(d.quarters.relative.Q1) < 0.1, ''] },
  { id: 'clutch-myth', page: '/myths/', quote: "Doesn't repeat. Being better in the 4th quarter",
    test: d => [Math.abs(d.quarters.relative.Q4) < 0.1, ''] },
  { id: 'rb-age', page: '/players/', quote: 'From about 26, workload falls each year.',
    test: d => { const a = d.players.rb_age.filter(x => x.age >= 26 && x.players >= 20); return [a.length >= 4 && a.every(x => x.carries_change < 0), JSON.stringify(a.map(x => [x.age, x.carries_change]))]; } },
  { id: 'rb-age-eff', page: '/players/', quote: 'Efficiency per carry changes much less',
    test: d => { const a = d.players.rb_age.filter(x => x.age >= 26 && x.age <= 30); return [a.every(x => Math.abs(x.per_carry_change) < 0.05), '']; } },
  { id: 'fourth-conv', page: '/myths/', quote: 'and still converted about as often',
    test: d => { const f = d.myths.fourth_down; return [Math.abs(f[0].conv - f[f.length - 1].conv) < 0.06, `${f[0].conv} vs ${f[f.length - 1].conv}`]; } },
  { id: 'home-shrunk', page: '/myths/', quote: "It's smaller than it used to be.",
    test: d => { const hw = d.trends.filter(r => r.home_win != null && r.season <= d.meta.last_full_season);
      const pre = hw.filter(r => r.season <= 2018), post = hw.filter(r => r.season >= 2019 && r.season !== 2020);
      const m = (a, k) => a.reduce((s, r) => s + r[k], 0) / a.length;
      return [m(post, 'home_margin') < m(pre, 'home_margin') - 0.5 && m(post, 'home_win') < m(pre, 'home_win') - 0.02 && post.length >= 5,
        `margin ${m(pre, 'home_margin').toFixed(2)} -> ${m(post, 'home_margin').toFixed(2)}, win ${m(pre, 'home_win').toFixed(3)} -> ${m(post, 'home_win').toFixed(3)}`]; } },
  { id: 'home-before-fans', page: '/myths/', quote: 'The drop showed up in 2019',
    test: d => { const hw = d.trends.filter(r => r.home_win != null && r.season <= 2018); const a = hw.reduce((s, r) => s + r.home_win, 0) / hw.length;
      return [by(d.trends, 'season', 2019).home_win < a - 0.03, ''] ; } },
  { id: 'refs-h1', page: '/refs/', quote: 'Referee crews call games differently. None shows a lasting lean toward home teams.',
    test: d => { const R = d.refs; return [R.tests.hold.p < 0.01 && R.tests.hdiff.p > 0.05 && Math.abs(R.persist.home_lean) < 0.2 && Math.abs(R.persist.home_win) < 0.2, JSON.stringify(R.persist)]; } },
  { id: 'refs-differ', page: '/refs/', quote: 'Crews really differ on holding and roughing the passer, and a crew\'s flag rate one season predicts the next',
    test: d => { const R = d.refs; return [R.tests.hold.p < 0.01 && R.tests.rtp.p < 0.01 && R.persist.flags > 0.2, ''] ; } },
  { id: 'refs-home-chance', page: '/refs/', quote: 'the gap between home and away flags is no bigger than chance',
    test: d => [d.refs.tests.hdiff.p > 0.05, String(d.refs.tests.hdiff.p)] },
  { id: 'refs-homewin', page: '/refs/', quote: 'Home teams\' win rate does vary by crew a bit more than chance',
    test: d => [d.refs.tests.homewin.p < 0.1 && Math.abs(d.refs.persist.home_win) < 0.2, String(d.refs.tests.homewin.p)] },
  { id: 'calibration', page: '/scorecard/', quote: 'Both stay close to the line. Ours runs a few points high in the middle',
    test: d => { const big = d.scorecard.calibration.filter(b => b.games >= 300), mk = d.scorecard.calibration_market.filter(b => b.games >= 300);
      const ok = [...big, ...mk].every(b => Math.abs(b.predicted - b.actual) <= 0.07) && big.filter(b => b.predicted > 0.5 && b.predicted < 0.75).some(b => b.predicted - b.actual > 0.01);
      return [ok, JSON.stringify(big.map(b => [b.predicted, b.actual]))]; } },
  { id: 'players-repeat', page: '/players/', quote: "Quarterbacks' efficiency carries over the most and running backs' the least, in every era. A big share of it is the player and his team together",
    test: d => { const R = Object.fromEntries(d.players.repeat.map(x => [x.role, x]));
      const eras = R.QB.by_era.map(e => e.era);
      const ok = eras.every(n => { const q = R.QB.by_era.find(e => e.era === n), r = R.RB.by_era.find(e => e.era === n), c = R.REC.by_era.find(e => e.era === n);
        return q && r && c && q.r > c.r && c.r > r.r; }) && d.players.repeat.every(x => x.r_new_team < x.r_same_team - 0.15);
      return [ok, JSON.stringify(d.players.repeat.map(x => [x.role, x.by_era.map(e => e.r)]))]; } },
  { id: 'fourth-down', page: '/myths/', quote: 'Not on fourth and short near midfield: going for it has gained more expected points than kicking in every era.',
    test: d => [d.myths.fourth_down.every(e => e.go_epa > e.kick_epa && e.go_n >= 50), ''] },
  { id: 'cold-dome', page: '/myths/', quote: 'Not anymore. It showed up in',
    test: d => { const c = d.myths.cold, e = c.by_era; return [e.length >= 2 && e[0].gap_vs_spread > 1 && e.slice(1).every(x => x.gap_vs_spread <= 0) && Math.abs(c.gap_vs_spread) < 2 * c.gap_se, JSON.stringify(e.map(x => x.gap_vs_spread))]; } },
  { id: 'cold-nothing', page: '/myths/', quote: 'nothing. With only a few dozen games per era',
    test: d => { const c = d.myths.cold; return [Math.abs(c.gap_vs_spread) < 2 * c.gap_se && c.by_era.every(e => e.dome_visitors.games < 100), ''] ; } },
  { id: 'thursday', page: '/myths/', quote: 'A bit more often, but not clearly more than chance.',
    test: d => { const t = d.myths.thursday, n = t.thursday.games, diff = t.thursday.home_win - t.other.home_win, se = Math.sqrt(0.25 / n);
      return [diff > 0 && diff < 2 * se && t.by_era.every(e => e.thursday.home_win > e.other.home_win), `${diff.toFixed(3)} vs 2se ${(2 * se).toFixed(3)}`]; } },
  { id: 'thursday-chance', page: '/myths/', quote: 'A gap that size on about 200 games could easily be chance.',
    test: d => { const t = d.myths.thursday; return [t.thursday.games > 150 && t.thursday.games < 260 && t.thursday.home_win - t.other.home_win < 2 * Math.sqrt(0.25 / t.thursday.games), ''] ; } },
  { id: 'rest', page: '/myths/', quote: 'Usually, but not in every era.',
    test: d => { const e = d.myths.rest.by_era, k = e.filter(x => x.home_4plus_more.home_margin > x.equal.home_margin + 1).length; return [k >= Math.ceil(e.length / 2) && k < e.length, `${k} of ${e.length}`]; } },
  { id: 'odds-home-high', page: '/odds/', quote: "That's a little more than home teams have actually won lately",
    test: d => { const M = d.model, pe = 1 / (1 + 10 ** (-M.hfa_elo / 400)), p = 1 / (1 + Math.exp(-(M.coef.intercept + M.coef.logit_elo * Math.log(pe / (1 - pe)))));
      const recent = d.trends.filter(r => r.home_win != null && r.season >= 2021 && r.season <= d.meta.last_full_season); const w = recent.reduce((s, r) => s + r.home_win, 0) / recent.length;
      return [p > w, `${p.toFixed(3)} vs ${w.toFixed(3)}`]; } },
  { id: 'refs-swing-dpi', page: '/refs/', quote: 'were defensive pass interference',
    test: d => [d.refs.swings.flags_10_pi > d.refs.swings.flags_10 / 3, ''] },
  { id: 'team-luck-stats', page: '/teams/', quote: 'barely carry over</a> from one half of a season to the next',
    test: d => [stat(d, 'Turnover margin').all < 0.25 && stat(d, 'Share of fumbles recovered').all < 0.1, ''] },
];

// A quote must appear on its page (or, for /teams/, on every team page).
export function runClaims(d, pages) {
  const text = p => p.body.replace(/\s+/g, ' ');
  return CLAIMS.map(c => {
    const targets = c.page === '/teams/' ? pages.filter(p => p.path.startsWith('/teams/')) : pages.filter(p => p.path === c.page);
    const present = targets.length > 0 && targets.every(p => text(p).includes(c.quote));
    if (!present && !c.optional) return { ...c, ok: false, why: 'quote not found on page (reworded? update the quote here)' };
    let ok, why;
    try { [ok, why] = c.test(d); } catch (e) { ok = false; why = `test error: ${e.message}`; }
    return { ...c, ok: Boolean(ok), why };
  });
}
