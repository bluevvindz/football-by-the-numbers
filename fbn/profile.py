"""Team pages: where each team ranks on a fixed list of stats this season, how much each stat carries over,
its games by efficiency, splits, kicking, scoring by quarter and franchise history."""
from __future__ import annotations

import numpy as np
import pandas as pd

PYTHAG = 2.37
KICK_FROM = 2021
KICK_BINS = [("Under 40 yards", 0, 39), ("40 to 49", 40, 49), ("50 or longer", 50, 99)]
NEUTRAL = "down in (1,2) and qtr<=3 and wp between .2 and .8"

# key: (group, label, numerator, denominator, 1 = higher is better / -1 = lower is better / 0 = a style, not a grade)
STATS = {
    "off_pass": ("Offense", "Passing: points added per play", "pass_epa", "pass_n", 1),
    "off_run": ("Offense", "Running: points added per play", "run_epa", "run_n", 1),
    "off_success": ("Offense", "Success rate", "succ", "n", 1),
    "off_big": ("Offense", "Big-play rate", "big", "n", 1),
    "off_third": ("Offense", "Third downs converted", "c3", "a3", 1),
    "off_int": ("Offense", "Interceptions thrown per dropback", "ints", "db", -1),
    "def_pass": ("Defense", "Passing: points allowed per play", "o_pass_epa", "o_pass_n", -1),
    "def_run": ("Defense", "Running: points allowed per play", "o_run_epa", "o_run_n", -1),
    "def_success": ("Defense", "Success rate allowed", "o_succ", "o_n", -1),
    "def_big": ("Defense", "Big-play rate allowed", "o_big", "o_n", -1),
    "def_third": ("Defense", "Third downs allowed", "o_c3", "o_a3", -1),
    "def_int": ("Defense", "Interceptions made per dropback faced", "o_ints", "o_db", 1),
    "to_margin": ("Bounces", "Turnover margin per game", "to_margin", "games", 1),
    "fum_rec": ("Bounces", "Share of fumbles recovered", "fum_kept", "fum_all", 1),
    "close": ("Bounces", "Record in one-score games", "close_w", "close_n", 1),
    "early_pass": ("Habits", "Early-down pass rate", "ed_pass", "ed_n", 0),
    "go": ("Habits", "Going for it on 4th and 3 or less", "go", "go_n", 0),
    "penalties": ("Habits", "Accepted penalties per game", "pens", "games", -1),
}


def _games(con, g: pd.DataFrame) -> pd.DataFrame:
    """One row per team per finished regular-season game, as sums, so any span of games can be pooled."""
    side = """select season, game_id, {t} team, count(*) n, sum(epa) epa, sum(case when pass=1 then epa end) pass_epa,
                sum(case when pass=1 then 1 else 0 end) pass_n, sum(case when rush=1 then epa end) run_epa,
                sum(case when rush=1 then 1 else 0 end) run_n, sum(success) succ,
                sum(case when (pass=1 and yards_gained>=20) or (rush=1 and yards_gained>=10) then 1 else 0 end) big,
                sum(third_down_converted) c3, sum(third_down_converted)+sum(third_down_failed) a3,
                sum(interception) ints, sum(qb_dropback) db, sum(interception)+sum(fumble_lost) gives, sum(fumble) fum,
                sum(fumble_lost) lost, sum(case when {neutral} then pass else 0 end) ed_pass,
                sum(case when {neutral} then 1 else 0 end) ed_n
              from plays where epa is not null group by all"""
    o = con.sql(side.format(t="posteam", neutral=NEUTRAL)).df()
    d = con.sql(side.format(t="defteam", neutral=NEUTRAL)).df().drop(columns="season")
    d.columns = [c if c in ("game_id", "team") else "o_" + c for c in d.columns]
    go = con.sql("""select game_id, posteam team, sum(case when play_type in ('pass','run') then 1 else 0 end) go, count(*) go_n
                    from pbp where season_type='REG' and down=4 and ydstogo<=3 and play_type in ('pass','run','punt','field_goal')
                      and coalesce(qb_kneel,0)=0 group by all""").df()
    pen = con.sql("""select game_id, penalty_team team, count(*) pens from pbp
                     where season_type='REG' and penalty=1 and penalty_team is not null group by all""").df()
    r = g[(g.game_type == "REG") & g.result.notna()]
    cols = ["game_id", "week"]
    home = r[cols].assign(team=r.home_team, opp=r.away_team, site=np.where(r.location == "Neutral", "neutral", "home"), pf=r.home_score, pa=r.away_score)
    away = r[cols].assign(team=r.away_team, opp=r.home_team, site=np.where(r.location == "Neutral", "neutral", "away"), pf=r.away_score, pa=r.home_score)
    x = pd.concat([home, away]).merge(o, on=["game_id", "team"]).merge(d, on=["game_id", "team"])
    x = x.merge(go, on=["game_id", "team"], how="left").merge(pen, on=["game_id", "team"], how="left")
    x[["go", "go_n", "pens"]] = x[["go", "go_n", "pens"]].fillna(0)
    x["margin"] = x.pf - x.pa
    x["win"] = (x.margin > 0) + 0.5 * (x.margin == 0)
    x["games"] = 1
    x["to_margin"] = x.o_gives - x.gives
    x["fum_all"] = x.fum + x.o_fum
    x["fum_kept"] = x.fum - x.lost + x.o_lost
    x["close_n"] = (x.margin.abs() <= 8).astype(int)
    x["close_w"] = x.win * x.close_n
    x["net"] = x.epa / x.n - x.o_epa / x.o_n
    return x.sort_values(["season", "team", "week"]).reset_index(drop=True)


def _pool(x: pd.DataFrame, by: list[str]) -> pd.DataFrame:
    need = sorted({c for v in STATS.values() for c in v[2:4]})
    s = x.groupby(by)[need].sum()
    return pd.DataFrame({k: s[v[2]] / s[v[3]].where(s[v[3]] > 0) for k, v in STATS.items()})


def carry_over(x: pd.DataFrame, eras: list[dict], last_full: int) -> dict:
    """Correlation of each stat between the first and second half of the same season, overall and by era."""
    h = x[x.season <= last_full].copy()
    n = h.groupby(["season", "team"]).cumcount()
    h["half"] = np.where(n < h.groupby(["season", "team"]).game_id.transform("size") / 2, 1, 2)
    p = _pool(h, ["season", "team", "half"])
    # against that season's league average, so league-wide drift (more passing, more 4th-down tries) isn't counted as a team trait
    p = (p - p.groupby(["season", "half"]).transform("mean")).unstack("half")
    yr = p.index.get_level_values("season")
    out = {}
    for k in STATS:
        a, b = p[(k, 1)], p[(k, 2)]
        out[k] = {"all": round(float(a.corr(b)), 3),
                  "by_era": {e["name"]: round(float(a[m].corr(b[m])), 3) for e in eras
                             if (m := (yr >= e["from"]) & (yr <= e["to"])).sum() >= 50}}
    return out


def _rec(z: pd.DataFrame) -> dict:
    return {"w": int((z.margin > 0).sum()), "l": int((z.margin < 0).sum()), "t": int((z.margin == 0).sum()),
            "margin": round(float(z.margin.mean()), 1) if len(z) else None}


def _history(g: pd.DataFrame, season: int) -> dict:
    r = g[(g.game_type == "REG") & g.result.notna() & (g.season <= season)]
    z = pd.concat([pd.DataFrame({"season": r.season, "team": r.home_team, "pf": r.home_score, "pa": r.away_score}),
                   pd.DataFrame({"season": r.season, "team": r.away_team, "pf": r.away_score, "pa": r.home_score})])
    z["win"] = (z.pf > z.pa) + 0.5 * (z.pf == z.pa)
    z["w"], z["l"], z["t"] = z.pf > z.pa, z.pf < z.pa, z.pf == z.pa
    s = z.groupby(["team", "season"]).agg(n=("win", "size"), win=("win", "mean"), w=("w", "sum"), l=("l", "sum"), t=("t", "sum"),
                                          pf=("pf", "sum"), pa=("pa", "sum")).reset_index()
    s["exp"] = s.pf ** PYTHAG / (s.pf ** PYTHAG + s.pa ** PYTHAG)
    return {t: [[int(v.season), int(v.w), int(v.l), int(v.t), round(float(v.win), 3), round(float(v.exp), 3)] for v in y.itertuples()]
            for t, y in s.groupby("team")}


def _kicks(con, season: int) -> tuple[dict, list]:
    k = con.sql(f"""select season, posteam team, kick_distance yd, (field_goal_result='made')::int made from pbp
                    where season_type='REG' and field_goal_attempt=1 and kick_distance is not null and season>={KICK_FROM}""").df()
    cur, lg = k[k.season == season], []
    for name, lo, hi in KICK_BINS:
        z = k[k.yd.between(lo, hi)]
        lg.append({"bin": name, "att": int(len(z)), "made": int(z.made.sum())})
    teams = {t: [[int(y[y.yd.between(lo, hi)].made.sum()), int(y.yd.between(lo, hi).sum())] for _, lo, hi in KICK_BINS] for t, y in cur.groupby("team")}
    return teams, lg


def _quarters(con, season: int) -> dict:
    q = con.sql(f"""select game_id, home_team, away_team, qtr, max(total_home_score) hs, max(total_away_score) aws from pbp
                    where season_type='REG' and season={season} and qtr<=4 group by all""").df().sort_values(["game_id", "qtr"])
    q["hq"] = q.groupby("game_id").hs.diff().fillna(q.hs)
    q["aq"] = q.groupby("game_id").aws.diff().fillna(q.aws)
    t = pd.concat([pd.DataFrame({"team": q.home_team, "qtr": q.qtr, "f": q.hq, "a": q.aq}),
                   pd.DataFrame({"team": q.away_team, "qtr": q.qtr, "f": q.aq, "a": q.hq})])
    m = t.groupby(["team", "qtr"])[["f", "a"]].mean()
    return {tm: [[round(float(v.f), 1), round(float(v.a), 1)] for v in y.itertuples()] for tm, y in m.groupby("team")}


def build(con, g: pd.DataFrame, season: int, last_full: int, eras: list[dict]) -> dict:
    x = _games(con, g)
    cur = x[x.season == season]
    vals = _pool(cur, ["team"])
    carry = carry_over(x, eras, last_full)
    stats = []
    for k, (group, label, _, _, better) in STATS.items():
        v = vals[k].dropna()
        rk = v.rank(ascending=better < 0, method="min").astype(int)
        stats.append({"key": k, "group": group, "label": label, "better": better, "carry": carry[k],
                      "values": {t: [round(float(v[t]), 4), int(rk[t])] for t in v.sort_values(ascending=better < 0).index}})
    now = cur.groupby("team").win.mean()
    good = set(now[now > 0.5].index)
    kicks, kick_lg = _kicks(con, season)
    quarters, hist = _quarters(con, season), _history(g, season)
    teams = {}
    for t, y in cur.groupby("team"):
        teams[t] = {"games": [[r.game_id, round(float(r.net), 3)] for r in y.itertuples()],
                    "splits": {"home": _rec(y[y.site == "home"]), "away": _rec(y[y.site == "away"]), "neutral": _rec(y[y.site == "neutral"]),
                               "winning": _rec(y[y.opp.isin(good)]), "other": _rec(y[~y.opp.isin(good)])},
                    "kicks": kicks.get(t), "quarters": quarters.get(t), "history": hist.get(t, [])}
    # how often the more efficient team wins, all seasons: context for "outplayed but won"
    h = x[(x.net > 0) & (x.margin != 0)]
    return {"stats": stats, "teams": teams, "kick_league": {"from": KICK_FROM, "bins": kick_lg},
            "efficient_wins": {"games": int(len(h)), "share": round(float((h.margin > 0).mean()), 4)},
            "carry_from": int(x.season.min()), "carry_to": last_full}
