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
  { id: 'calibration', page: '/scorecard/', quote: 'Both track the line closely.',
    test: d => { const bad = [...d.scorecard.calibration, ...d.scorecard.calibration_market].filter(b => b.games >= 300 && Math.abs(b.predicted - b.actual) > 0.07); return [bad.length === 0, JSON.stringify(bad)]; } },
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
  { id: 'players-repeat', page: '/players/', quote: 'Quarterbacks and pass catchers who are efficient one year tend to be efficient the next. Running backs\' efficiency per carry carries over much less',
    test: d => { const r = Object.fromEntries(d.players.repeat.map(x => [x.role, x.r])); return [r.QB >= 0.3 && r.REC >= 0.3 && r.RB < 0.65 * Math.min(r.QB, r.REC), JSON.stringify(r)]; } },
  { id: 'rb-age', page: '/players/', quote: 'From about 26, workload falls each year.',
    test: d => { const a = d.players.rb_age.filter(x => x.age >= 26 && x.players >= 20); return [a.length >= 4 && a.every(x => x.carries_change < 0), JSON.stringify(a.map(x => [x.age, x.carries_change]))]; } },
  { id: 'rb-age-eff', page: '/players/', quote: 'Efficiency per carry changes much less',
    test: d => { const a = d.players.rb_age.filter(x => x.age >= 26 && x.age <= 30); return [a.every(x => Math.abs(x.per_carry_change) < 0.05), '']; } },
  { id: 'speed-drafted', page: '/players/', quote: 'Speed gets receivers drafted',
    test: d => { const b = d.combine.WR.buckets; return [b[0].drafted > b[b.length - 1].drafted + 0.2, ''] ; } },
  { id: 'forty-no-link', page: '/players/', quote: '40 time has almost no link to how much they added per target',
    test: d => [Math.abs(d.combine.WR.corr_forty_efficiency) < 0.15, String(d.combine.WR.corr_forty_efficiency)] },
  { id: 'fourth-down', page: '/myths/', quote: 'Not on fourth and short near midfield: going for it has beaten kicking in every era.',
    test: d => [d.myths.fourth_down.every(e => e.go_epa > e.kick_epa && e.go_n >= 50), ''] },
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
  { id: 'cold-dome', page: '/myths/', quote: "The data doesn't support it.",
    test: d => { const c = d.myths.cold; return [c.dome_visitors.home_margin <= c.other_visitors.home_margin + 2 && c.dome_visitors.home_vs_spread <= c.other_visitors.home_vs_spread + 2, JSON.stringify(c)]; } },
  { id: 'thursday', page: '/myths/', quote: 'About the same.',
    test: d => { const t = d.myths.thursday; return [Math.abs(t.thursday.home_win - t.other.home_win) < 0.04, ''] ; } },
  { id: 'rest', page: '/myths/', quote: '<p>A little.',
    test: d => { const r = d.myths.rest; const g = r.home_4plus_more.home_margin - r.equal.home_margin; return [g > 0.5 && g < 4 && r.home_4plus_less.home_margin < r.equal.home_margin, String(g)]; } },
  { id: 'refs-h1', page: '/refs/', quote: 'Referee crews call games differently. None shows a lasting lean toward home teams.',
    test: d => { const R = d.refs; return [R.tests.hold.p < 0.01 && R.tests.hdiff.p > 0.05 && Math.abs(R.persist.home_lean) < 0.2 && Math.abs(R.persist.home_win) < 0.2, JSON.stringify(R.persist)]; } },
  { id: 'refs-differ', page: '/refs/', quote: 'Crews really differ on holding and roughing the passer, and a crew\'s flag rate one season predicts the next',
    test: d => { const R = d.refs; return [R.tests.hold.p < 0.01 && R.tests.rtp.p < 0.01 && R.persist.flags > 0.2, ''] ; } },
  { id: 'refs-home-chance', page: '/refs/', quote: 'the gap between home and away flags is no bigger than chance',
    test: d => [d.refs.tests.hdiff.p > 0.05, String(d.refs.tests.hdiff.p)] },
  { id: 'refs-homewin', page: '/refs/', quote: 'Home teams\' win rate does vary by crew a bit more than chance',
    test: d => [d.refs.tests.homewin.p < 0.1 && Math.abs(d.refs.persist.home_win) < 0.2, String(d.refs.tests.homewin.p)] },
  { id: 'team-luck-stats', page: '/teams/', quote: 'barely carry over</a> from week to week',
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
