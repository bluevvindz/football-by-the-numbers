"""Build every public figure from the raw store. Returns one dict; export.py writes it out."""
from __future__ import annotations

import pandas as pd
import yaml

from fbn import analysis as A
from fbn import gameday, load, profile
from fbn import model as M
from fbn.core import CONFIG_DIR, log, utcnow

# Betting lines (spreads, totals, moneylines) in the nflverse schedule file have no documented upstream, and the
# spread/total columns arrived with the columns we dropped as likely Pro-Football-Reference data. Until a line
# source with documented terms exists they are not used anywhere: blanked here, so nothing downstream can use them.
LINES = False
LINE_COLS = ["home_moneyline", "away_moneyline", "spread_line", "total_line"]


def eras() -> list[dict]:
    return yaml.safe_load((CONFIG_DIR / "eras.yml").read_text())


def build() -> dict:
    E = eras()
    con = load.connect()
    g = load.schedules()
    if not LINES:
        g = g.assign(**{c: float("nan") for c in LINE_COLS if c in g})
    T = load.teams()
    season = int(g.season.max())
    cur = g[(g.season == season) & (g.game_type == "REG")]
    played = cur[cur.result.notna()]
    if not len(played):            # before Week 1: show last season
        season -= 1
        cur = g[(g.season == season) & (g.game_type == "REG")]
        played = cur[cur.result.notna()]
    done_reg = cur.result.notna().all()
    last_full = season if done_reg else season - 1
    through_week = int(played.week.max())
    log.info("season %s through week %s (last full regular season %s)", season, through_week, last_full)

    tge = M.team_game_epa(con)
    d, mdl = M.blend(g, tge)
    tg = A.team_games(con, g)
    ps = A.player_seasons(con)
    roster, officials = load.small("players"), load.small("officials")
    try:
        weather = load.small("weather")
    except FileNotFoundError:
        weather = None
    gw = A.with_weather(g, weather)

    upcoming = d[(d.season == season) & d.result.isna()].sort_values(["week", "gameday", "gametime"])
    next_week = int(upcoming.week.min()) if len(upcoming) else None
    games_next = upcoming[upcoming.week == next_week] if next_week else upcoming.iloc[:0]

    finals = g[g.result.notna()]
    pbp_games = {r[0] for r in con.sql("select distinct game_id from pbp").fetchall()}
    missing_pbp = sorted(set(finals.game_id) - pbp_games)
    res = {
        "coverage": {"finals": int(len(finals)), "with_pbp": int(len(finals) - len(missing_pbp)), "missing_pbp": missing_pbp[:20],
                     "first_season": int(g.season.min())},
        "meta": {"built_at": utcnow().isoformat(), "season": season, "through_week": through_week,
                 "last_game_date": str(played.gameday.max()), "last_full_season": last_full, "regular_season_done": bool(done_reg),
                 "next_week": next_week, "eras": E, "first_season": int(g.season.min())},
        "teams": {"list": T.to_dict("records"), "standings": A.standings(tg, g, T, season)},
        "model": {"coef": mdl["coef"], "elo": {t: mdl["elo"][t] for t in T.team}, "epa": {t: mdl["epa"].get(t, 0.0) for t in T.team},
                  "hfa_elo": mdl["hfa_elo"]},
        "games": [{"game_id": r.game_id, "week": int(r.week), "type": r.game_type, "day": str(r.gameday), "time": r.gametime,
                   "home": r.home_team, "away": r.away_team, "neutral": r.location == "Neutral",
                   "home_score": None if pd.isna(r.home_score) else int(r.home_score),
                   "away_score": None if pd.isna(r.away_score) else int(r.away_score),
                   "p_home": round(float(r.p_model), 4), "elo_home": round(float(r.elo_home), 1), "elo_away": round(float(r.elo_away), 1)}
                  for r in d[d.season == season].itertuples()],
        "next_games": [r.game_id for r in games_next.itertuples()],
        "scorecard": M.scorecard(d, E, season),
        "season_backtest": M.season_wins_backtest(d, 2010, last_full),
        "sim": M.simulate(d, T, season),
        "luck": A.luck(tg, E, last_full),
        "quarters": A.quarters(con, E, last_full),
        "trends": A.trends(con, g),
        "myths": A.myths(con, gw, E),
        "players": A.players(ps, roster, season, last_full, E),
        "refs": A.refs(con, g, officials, season, last_full),
        "tendencies": A.tendencies(con, season),
        "market": A.market(gw, E) if LINES else None,
        "profiles": profile.build(con, g, season, last_full, E),
        "wp": A.wp_charts(con, season),
    }
    res["gameday"] = gameday.build(con, res, season)
    res["_frame"] = d   # for checks and the live prediction log; not exported
    return res
