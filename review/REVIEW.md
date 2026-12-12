# Review package: Lucky or Good (football site)

You are reviewing a self-updating public website before launch. Please be hostile. It is a portfolio piece that must hold up "as if the whole internet is looking": every number must trace to the data, no claim may go further than the data supports, and the code must run unattended.

## What it is

**Lucky or Good: football records, stress-tested** (planned for football.secondorderdata.com). It covers:

- Which NFL records are real: each team's record compared with what its points scored and allowed predict.
- Which stats carry over from one stretch to the next.
- Player value against salary.
- Myths, tested era by era.
- A betting-line scorecard (no picks).
- Referee crews, kept anonymous.
- A pick-two-teams win chance and playoff odds from a model that is graded in public against the betting market. It loses to the market, and the site says so.

There are two parts:

1. **Pipeline (`fbn/`, Python).** It downloads nflverse releases, computes everything, runs a publish gate, and writes `public/v1/{site,wp,predictions,status}.json`.
2. **Static site (`site/`, Node, no dependencies).** It builds HTML from `site.json`. Every fixed sentence that depends on the data is guarded in `site/src/lib/claims.js`, and the build fails if any guard stops holding.

A **game-day redesign** is under way. It is in `review/prototype/index.html`: open it in a browser, with data embedded and no server needed. It adds:

- 0 to 99 team ratings we compute ourselves.
- A matchup simulator.
- "You're the coach" fourth-down calls compared with history.
- A "you pick the winners" playoff simulation that runs in the browser.

Please review its numbers and logic too.

## Rules the project holds itself to

- **Data:** nflverse (CC BY 4.0). FTN charting (CC BY-SA 4.0) credited as "FTN Data via nflverse". **No Pro Football Reference data**, because its terms forbid this use. The Combine section was removed for that reason. If you find anything else that traces to PFR, flag it.
- **No betting advice.** No line is shown for an upcoming game. Market odds are logged only after kickoff.
- **Every claim must hold within eras**, not only pooled: 1999–2010, 2011–2019, 2020, 2021 on (`config/eras.yml`).
- **No causal wording beyond the data.** Never say referees "decided" or "favored" games.
- **The model's forecasts are frozen at kickoff** (`fbn/export.py:update_log`).

## How to run

```
pip install -r requirements.txt
# Full pipeline: downloads ~1 GB of nflverse play-by-play (1999-now) on first run
FBN_DATA_DIR=/tmp/fbn/data FBN_PRIVATE_DIR=/tmp/fbn/private python -m fbn run
# Or skip it and build the site from the snapshot in this folder (data through Dec 10, 2026):
cd site && FBN_DATA_DIR=../review/snapshot node scripts/check-claims.mjs && FBN_DATA_DIR=../review/snapshot node scripts/build.mjs
python -m http.server -d dist 8000
pytest -q && ruff check fbn scripts tests
```

Raw tables are cached under `FBN_PRIVATE_DIR/raw/` (`pbp/season=YYYY.parquet`, `schedules`, `contracts`, `players`, `ftn/`). You can query them with DuckDB or pandas.

## Where the numbers come from

| Area | Code | Output key in site.json |
|---|---|---|
| Elo, EPA rating, blend, market odds, scorecard, season backtest, season simulation | `fbn/model.py` | `model`, `scorecard`, `season_backtest`, `sim` |
| Luck and carry-over, close games, standings, trends | `fbn/analysis.py` (`luck`, `standings`, `trends`) | `luck`, `teams.standings`, `trends` |
| Quarter patterns | `analysis.quarters` | `quarters` |
| Myths (fourth down, dome teams in the cold, Thursday, rest) | `analysis.myths` | `myths` |
| Players (carry-over, leaders, QB value against cap) | `analysis.players` | `players` |
| Referees (permutation tests, persistence, crews, flag swings) | `analysis.refs` | `refs` |
| Team tendencies (FTN) | `analysis.tendencies` | `tendencies` |
| Betting-line situations | `analysis.market` | `market` |
| Win probability within games ("where it turned") | `analysis.wp_charts` | `wp.json` |
| Publish gate | `fbn/checks.py` | `run_report.json` |
| Claim guards (32) | `site/src/lib/claims.js` | `review/claims_report.json` |

## Headline numbers to recompute independently

Please recompute these yourself from the raw play-by-play and schedules, not from our code:

1. **Model vs market, 2006–2026 (5,474 games, ties excluded).** Model picked 64.4% of winners, market 66.4%. Brier score 0.2189 vs 0.2111. The market wins in every era.
2. **Home teams.** 1999–2018: won 57.4%, average margin +2.6. 2019–2025 without 2020: won 53.6%, margin +1.7.
3. **"Lucky" teams.** 97 teams that won at least 75% of five or more one-score games (one score = decided by 8 points or less). The next season they won 52% of close games, and their overall win rate fell from 73% to 54%.
4. **What carries over.** Correlation between the first and second half of a season: offense EPA per play 0.59, one-score record 0.05, share of fumbles recovered −0.03.
5. **Fourth and 1–2 between the 40s.** Defined as win probability 10–90% and quarters 1–3. Going for it beat kicking on EPA in every era.
6. **Referees, 2015 on.** 34 of 3,089 regular-season games had a single accepted flag (a no-play or pre-snap penalty) move the home team's win chance by 20+ percentage points.
7. **Season backtest.** At Week 9, playing out the season with Elo misses final wins by 1.46 on average, against 1.72 for "keep the current pace" (2010–2025).

## Known weaknesses (already disclosed or not yet fixed)

- **Hindsight in the model settings.** The Elo and EPA settings (K=20, home edge 48, revert 1/3, EPA decay 0.92) were picked with all seasons visible. Only the logistic blend is refit walk-forward. The live log is the only fully clean test.
- **Home edge.** The model gives home teams about 57% when the two teams are evenly rated. Since 2019, home teams have won about 54%. The calibration bins in the middle run a few points high.
- **Playoff simulation.** Tiebreakers are simplified (no head-to-head), and team strength is held fixed during a simulated season, so the odds are overconfident.
- **Carry-over method.** The split-half tests use chronological halves, not odd and even weeks.
- **Weather.** Temperature and wind come from the schedule file. They are missing for 17% of outdoor games since 2020, and their upstream source is undocumented (it could be PFR).
- **Referee assignments.** These also come from the schedule file, with the same provenance question.
- **Contracts.** OverTheCap via nflverse. Terms are unverified, so only aggregates and cap share are shown.
- **Prototype team ratings.** 75 + 8 × z-score of this season's EPA splits, clamped to 55–99. These are not shrunk for sample size.
- **Prototype "You're the coach".** "Similar spots" means the same distance (±1 yard past 2), field position ±6 yards, win chance ±12 points, and fourth quarter or not, 2015–2025. Coaches choose when to go for it (selection bias), and the site says so.
- **Prototype matchup simulation.** Margins are normal around probit(p) × 13.5, and totals come from season scoring. The scores are illustrative only.

## An earlier review already found and we fixed

- The referee swing table was signed from the offense's point of view. It now uses the home team's.
- Dome status was assigned by franchise. It now uses each team's roof that season, and the verdict changed to "held 1999–2010, then flipped".
- Thursday and rest effects are now split by era. Thursday excludes the opener and Thanksgiving.
- Player carry-over is now measured against the season average, split by era, and shown for players who changed teams.
- The Combine data was removed (it comes from PFR).
- Market odds were being logged before kickoff. That was removed.
- The first scorecard era label was corrected to 2006–2010.

## What we want back

1. **Verdict:** ship, ship with fixes, or don't ship.
2. **Ranked findings.** For each one, give the page or file and line, the exact quote, what's wrong, your recomputed evidence, and a fix. Split them into must-fix and nice-to-have.
3. **For each headline number above:** whether it matches your recomputation, or what you get instead.
4. **Data sources:** anything that traces to PFR or another source the rules exclude.
5. **Code risks:** anything likely to break when it runs unattended (a new season, a missing week, the Super Bowl week, 2027 schedule changes, nflverse schema changes).
6. **Prototype:** whether any number, rating or simulation is misleading, and how you would make the ratings defensible.
