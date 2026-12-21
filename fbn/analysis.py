"""Every tested finding on the site. Each function returns plain dicts for the JSON files; the site's
sentences about them are guarded in site/src/lib/claims.js."""
from __future__ import annotations

import numpy as np
import pandas as pd

PYTHAG = 2.37   # points-based expected win% exponent (Football Outsiders' value)


def era_of(season: int, eras: list[dict]) -> str:
    for e in eras:
        if e["from"] <= season <= e["to"]:
            return e["name"]
    return "other"


# ------------------------------------------------------------ team-games

def team_games(con, g: pd.DataFrame) -> pd.DataFrame:
    """One row per team per regular-season game: result, margin, efficiency, turnovers, fumbles."""
    s = con.sql("""
        with o as (select season, game_id, posteam team, avg(epa) off_epa, avg(case when pass=1 then epa end) pass_epa,
                     avg(case when rush=1 then epa end) rush_epa, avg(success) sr,
                     sum(third_down_converted) c3, sum(third_down_converted)+sum(third_down_failed) a3,
                     sum(interception)+sum(fumble_lost) giveaways, sum(fumble) fum, sum(fumble_lost) fum_lost
                   from plays group by all),
             d as (select game_id, defteam team, avg(epa) def_epa, sum(interception)+sum(fumble_lost) takeaways,
                     sum(fumble) ofum, sum(fumble_lost) ofum_lost from plays group by all)
        select o.*, d.def_epa, d.takeaways, d.ofum, d.ofum_lost from o join d using (game_id, team)""").df()
    r = g[(g.game_type == "REG") & g.result.notna()][["game_id", "week", "home_team", "away_team", "result", "home_score", "away_score"]]
    home = r.rename(columns={"home_team": "team", "away_team": "opp"}).assign(margin=r.result, pf=r.home_score, pa=r.away_score)
    away = r.rename(columns={"away_team": "team", "home_team": "opp"}).assign(margin=-r.result, pf=r.away_score, pa=r.home_score)
    tg = pd.concat([home, away])[["game_id", "week", "team", "opp", "margin", "pf", "pa"]].merge(s, on=["game_id", "team"])
    tg["win"] = (tg.margin > 0) + 0.5 * (tg.margin == 0)
    tg["net_epa"] = tg.off_epa - tg.def_epa
    tg["close"] = tg.margin.abs() <= 8
    return tg.sort_values(["season", "team", "week"]).reset_index(drop=True)


def _season_stats(x: pd.DataFrame) -> dict:
    fum = x.fum.sum() + x.ofum.sum()
    return {"win": x.win.mean(), "pd": x.margin.mean(), "net_epa": x.net_epa.mean(), "off_epa": x.off_epa.mean(),
            "def_epa": -x.def_epa.mean(), "pass_epa": x.pass_epa.mean(), "rush_epa": x.rush_epa.mean(),
            "to_margin": (x.takeaways.sum() - x.giveaways.sum()) / len(x), "third": x.c3.sum() / max(1, x.a3.sum()),
            "fum_rec": (1 - (x.fum_lost.sum() + x.ofum.sum() - x.ofum_lost.sum()) / fum) if fum else np.nan,
            "close_win": x[x.close].win.mean() if x.close.any() else np.nan}


STAT_LABELS = {"off_epa": "Offense: points added per play", "net_epa": "Points added per play, offense minus defense",
               "pd": "Point differential", "pass_epa": "Passing: points added per play", "win": "Win-loss record",
               "def_epa": "Defense: points saved per play", "third": "Third-down conversion rate",
               "rush_epa": "Running: points added per play", "to_margin": "Turnover margin",
               "close_win": "Record in one-score games", "fum_rec": "Share of fumbles recovered"}


def luck(tg: pd.DataFrame, eras: list[dict], last_full: int) -> dict:
    """What carries over from the first half of a season to the second, and close-game records year to year."""
    x = tg[tg.season <= last_full].copy()
    x["gn"] = x.groupby(["season", "team"]).cumcount()
    x["half"] = np.where(x.gn < x.groupby(["season", "team"]).gn.transform("max") / 2 + 0.5, 1, 2)
    rows = []
    for (s, t, h), y in x.groupby(["season", "team", "half"]):
        rows.append({"season": s, "team": t, "half": h, **_season_stats(y)})
    H = pd.DataFrame(rows).pivot_table(index=["season", "team"], columns="half").reset_index()
    out = []
    for stat, label in STAT_LABELS.items():
        rec = {"stat": stat, "label": label, "repeat": {}, "predicts_wins": {}}
        for e in eras + [{"name": "all", "from": 0, "to": 9999}]:
            z = H[(H.season >= e["from"]) & (H.season <= e["to"])]
            if len(z) < 50:
                continue
            rec["repeat"][e["name"]] = round(float(z[(stat, 1)].corr(z[(stat, 2)])), 3)
            rec["predicts_wins"][e["name"]] = round(float(z[(stat, 1)].corr(z[("win", 2)])), 3)
        out.append(rec)
    out.sort(key=lambda r: -r["repeat"]["all"])
    # close-game records, next season
    S = pd.DataFrame([{"season": s, "team": t, "close_n": int(y.close.sum()), "close_pct": y[y.close].win.mean() if y.close.any() else np.nan,
                       "win": y.win.mean()} for (s, t), y in x.groupby(["season", "team"])])
    N = S.copy()
    N["season"] -= 1
    j = S.merge(N, on=["season", "team"], suffixes=("", "_next"))

    def grp(mask, name):
        z = j[mask]
        res = {"group": name, "team_seasons": int(len(z)), "close_pct": round(float(z.close_pct.mean()), 4),
               "close_pct_next": round(float(z.close_pct_next.mean()), 4), "win": round(float(z.win.mean()), 4),
               "win_next": round(float(z.win_next.mean()), 4), "by_era": []}
        for e in eras:
            ze = z[(z.season >= e["from"]) & (z.season <= e["to"])]
            if len(ze) >= 8:
                res["by_era"].append({"era": e["name"], "n": int(len(ze)), "close_pct_next": round(float(ze.close_pct_next.mean()), 3),
                                      "win_change": round(float((ze.win_next - ze.win).mean()), 3)})
        return res
    lucky = grp((j.close_n >= 5) & (j.close_pct >= 0.75), "won 75%+ of 5 or more one-score games")
    unlucky = grp((j.close_n >= 5) & (j.close_pct <= 0.25), "won 25% or less of 5 or more one-score games")
    return {"halves": {"from": int(x.season.min()), "to": last_full, "team_seasons": int(len(H))}, "stats": out,
            "close": {"lucky": lucky, "unlucky": unlucky, "from": int(j.season.min()), "to": int(j.season.max()) + 1}}


def standings(tg: pd.DataFrame, g: pd.DataFrame, teams: pd.DataFrame, season: int) -> list[dict]:
    """This season's record against what scoring and play-by-play efficiency say."""
    x = tg[tg.season == season]
    out = []
    for t in teams.team:
        y = x[x.team == t]
        if not len(y):   # hasn't played yet this season (e.g. after a Thursday opener)
            out.append({"team": t, "games": 0, "w": 0, "l": 0, "t": 0, "wins": 0, "pf": 0, "pa": 0, "expected_wins": 0.0, "over": 0.0,
                        "close_w": 0, "close_l": 0, "close_t": 0, "net_epa": 0.0, "off_epa": 0.0, "def_epa": 0.0, "to_margin": 0, "fum_rec": None})
            continue
        pf, pa, n = float(y.pf.sum()), float(y.pa.sum()), len(y)
        exp = n * pf ** PYTHAG / (pf ** PYTHAG + pa ** PYTHAG) if pf + pa > 0 else n / 2
        w, l, ti = int((y.margin > 0).sum()), int((y.margin < 0).sum()), int((y.margin == 0).sum())
        cw, cl = int(((y.margin > 0) & y.close).sum()), int(((y.margin < 0) & y.close).sum())
        ct = int(((y.margin == 0) & y.close).sum())
        fum = y.fum.sum() + y.ofum.sum()
        out.append({"team": t, "games": n, "w": w, "l": l, "t": ti, "wins": w + 0.5 * ti, "pf": int(pf), "pa": int(pa),
                    "expected_wins": round(exp, 2), "over": round(w + 0.5 * ti - exp, 4), "close_w": cw, "close_l": cl, "close_t": ct,
                    "net_epa": round(float(y.net_epa.mean()), 4), "off_epa": round(float(y.off_epa.mean()), 4),
                    "def_epa": round(float(y.def_epa.mean()), 4), "to_margin": int(y.takeaways.sum() - y.giveaways.sum()),
                    "fum_rec": round(float(1 - (y.fum_lost.sum() + y.ofum.sum() - y.ofum_lost.sum()) / fum), 3) if fum else None})
    df = pd.DataFrame(out)
    for c, asc in (("net_epa", False), ("off_epa", False), ("def_epa", True)):
        df[c + "_rank"] = df[c].rank(ascending=asc, method="min").astype(int)
    return df.to_dict("records")


# --------------------------------------------------------------- trends

def trends(con, g: pd.DataFrame) -> list[dict]:
    t = con.sql("""
        select season,
          avg(case when down in (1,2) and wp between .2 and .8 and qtr<=3 and play_type in ('pass','run') and coalesce(qb_kneel,0)=0 then pass end) neutral_pass,
          sum(case when down=4 and play_type in ('pass','run') and coalesce(qb_kneel,0)=0 then 1 else 0 end)::double
            / nullif(sum(case when down=4 and play_type in ('pass','run','punt','field_goal') then 1 else 0 end),0) go_rate,
          avg(case when down=4 and ydstogo<=2 and yardline_100 between 40 and 60 and wp between .1 and .9 and qtr<=3
                    and play_type in ('pass','run','punt','field_goal') then (play_type in ('pass','run'))::int end) go_short_mid,
          avg(case when kickoff_attempt=1 then touchback end) ko_touchback,
          sum(case when field_goal_attempt=1 and kick_distance>=50 then 1 else 0 end) fg50_att,
          avg(case when field_goal_attempt=1 and kick_distance>=50 then (field_goal_result='made')::int end) fg50_make,
          sum(two_point_attempt) two_pt,
          count(distinct game_id) games
        from pbp where season_type='REG' group by 1 order by 1""").df()
    r = g[(g.game_type == "REG") & g.result.notna() & (g.location == "Home")]
    hw = r.groupby("season").apply(lambda x: pd.Series({"home_win": ((x.result > 0) + 0.5 * (x.result == 0)).mean(),
                                                        "home_margin": x.result.mean(), "home_games": len(x)}), include_groups=False)
    t = t.merge(hw.reset_index(), on="season", how="left")
    for c in ("fg50_att", "two_pt", "games", "home_games"):
        t[c] = t[c].astype("Int64")
    return [{k: (None if pd.isna(v) else (round(float(v), 4) if isinstance(v, float) else int(v) if k != "season" else int(v)))
             for k, v in row.items()} for row in t.to_dict("records")]


# ---------------------------------------------------------------- myths

def dome_team_seasons() -> set:
    from fbn.venues import stadiums
    st = stadiums()
    out = set()
    d = st[st.kind.isin(["dome", "retractable"])]
    for team, a, b in zip(d.team, d["from"], d["to"]):
        for y in range(int(a), int(b) + 1):
            out.add((team, y))
    return out


def with_weather(g: pd.DataFrame, weather: pd.DataFrame | None) -> pd.DataFrame:
    """Adds stadium kind (outdoor/dome/retractable) and kickoff temp/wind (Open-Meteo) where we have them."""
    from fbn.venues import place
    g = g.merge(place(g)[["game_id", "kind"]], on="game_id", how="left")
    if weather is not None and len(weather):
        g = g.merge(weather.rename(columns={"temp_f": "temp", "wind_mph": "wind"})[["game_id", "temp", "wind"]], on="game_id", how="left")
    else:
        g["temp"], g["wind"] = np.nan, np.nan
    return g


def myths(con, g: pd.DataFrame, eras: list[dict]) -> dict:
    out = {}
    # 4th and 1-2 between the 40s, game in doubt, first three quarters: go vs kick
    d = con.sql("""select season, ydstogo, case when play_type in ('pass','run') then 'go' else 'kick' end dec, epa, fourth_down_converted conv
        from pbp where season_type='REG' and down=4 and ydstogo<=2 and yardline_100 between 40 and 60 and wp between .1 and .9 and qtr<=3
        and play_type in ('pass','run','punt','field_goal') and coalesce(qb_kneel,0)=0 and epa is not null""").df()
    rows = []
    for e in eras:
        z = d[(d.season >= e["from"]) & (d.season <= e["to"])]
        go, kick = z[z.dec == "go"], z[z.dec == "kick"]
        if len(go) and len(kick):
            rows.append({"era": e["name"], "go_n": int(len(go)), "kick_n": int(len(kick)), "go_epa": round(float(go.epa.mean()), 3),
                         "kick_epa": round(float(kick.epa.mean()), 3), "go_rate": round(len(go) / len(z), 3),
                         "conv": round(float(go.conv.mean()), 3), "go_yds": round(float(go.ydstogo.mean()), 2),
                         "kick_yds": round(float(kick.ydstogo.mean()), 2)})
    out["fourth_down"] = rows
    reg = g[(g.game_type == "REG") & g.result.notna()].copy()
    # dome teams in the cold (outdoor games at 35F or colder), vs the point spread
    # a "dome team" plays its home games under a roof that season (a dome or a retractable roof), from our
    # stadium table; "cold" = an outdoor stadium at 35F or colder at kickoff (Open-Meteo)
    dome_ts = dome_team_seasons()
    cold = reg[(reg.temp <= 35) & (reg.kind == "outdoor") & reg.spread_line.notna()].copy()
    cold["away_dome"] = [(a, s_) in dome_ts for a, s_ in zip(cold.away_team, cold.season)]
    cold["vs_spread"] = cold.result - cold.spread_line   # home margin beyond the line

    def grp(z):
        dv, ov = z[z.away_dome], z[~z.away_dome]
        se = float(np.sqrt(dv.vs_spread.var() / max(len(dv), 1) + ov.vs_spread.var() / max(len(ov), 1))) if len(dv) > 1 else None
        return {"dome_visitors": {"games": int(len(dv)), "home_margin": round(float(dv.result.mean()), 2) if len(dv) else None,
                                  "home_vs_spread": round(float(dv.vs_spread.mean()), 2) if len(dv) else None},
                "other_visitors": {"games": int(len(ov)), "home_margin": round(float(ov.result.mean()), 2),
                                   "home_vs_spread": round(float(ov.vs_spread.mean()), 2)},
                "gap_vs_spread": round(float(dv.vs_spread.mean() - ov.vs_spread.mean()), 2) if len(dv) else None,
                "gap_se": round(se, 2) if se else None}
    out["cold"] = None if not cold.away_dome.any() else {"from": int(cold.season.min()), "to": int(cold.season.max()), **grp(cold),
                   "by_era": [{"era": e["name"], **grp(cold[(cold.season >= e["from"]) & (cold.season <= e["to"])])}
                              for e in eras if ((cold.season >= e["from"]) & (cold.season <= e["to"]) & cold.away_dome).sum() >= 15]}
    # Thursday games: home edge vs other days (from 2012, when Thursday games became weekly)
    # leave out the season opener and Thanksgiving, which are Thursday games with fixed or special hosts
    h = reg[(reg.season >= 2012) & (reg.location == "Home")].copy()
    gd = pd.to_datetime(h.gameday)
    special = (h.week == 1) | ((gd.dt.month == 11) & (gd.dt.day >= 22) & (gd.dt.day <= 28))
    thu = (h.weekday == "Thursday") & ~special
    oth = h.weekday != "Thursday"

    def tw(z, m1, m2):
        return {"thursday": {"games": int(m1.sum()), "home_win": round(float((z[m1].result > 0).mean()), 3)},
                "other": {"games": int(m2.sum()), "home_win": round(float((z[m2].result > 0).mean()), 3)}}
    out["thursday"] = {"from": 2012, **tw(h, thu, oth),
                       "by_era": [{"era": e["name"], **tw(h, thu & h.season.between(e["from"], e["to"]), oth & h.season.between(e["from"], e["to"]))}
                                  for e in eras if (thu & h.season.between(e["from"], e["to"])).sum() >= 30]}
    # rest edge
    h = reg[(reg.season >= 2006) & (reg.location == "Home")].copy()
    h["rd"] = h.home_rest - h.away_rest
    h["vs_spread"] = h.result - h.spread_line

    def rg(z):
        o = {}
        for k, m_ in (("home_4plus_more", z.rd >= 4), ("equal", z.rd == 0), ("home_4plus_less", z.rd <= -4)):
            v = z[m_].vs_spread.mean()
            o[k] = {"games": int(m_.sum()), "home_margin": round(float(z[m_].result.mean()), 2),
                    "home_vs_spread": None if pd.isna(v) else round(float(v), 2)}
        return o
    out["rest"] = {"from": 2006, **rg(h),
                   "by_era": [{"era": e["name"], **rg(h[h.season.between(e["from"], e["to"])])}
                              for e in eras if ((h.rd >= 4) & h.season.between(e["from"], e["to"])).sum() >= 30]}
    return out


# --------------------------------------------------------------- players

REC_COVERAGE_MIN = 0.8


def player_seasons(con) -> pd.DataFrame:
    q = con.sql("""
        select season,'QB' role, coalesce(passer_player_id, rusher_player_id) pid,
               mode(coalesce(passer_player_name, rusher_player_name)) name, mode(posteam) team, count(*) n, sum(qb_epa) epa
          from plays where qb_dropback=1 and coalesce(passer_player_id, rusher_player_id) is not null and qb_epa is not null
          group by all   -- scrambles carry the quarterback in the rusher columns only
        union all
        select season,'RB', rusher_player_id, mode(rusher_player_name), mode(posteam), count(*), sum(epa)
          from plays where rush=1 and coalesce(qb_scramble,0)=0 and rusher_player_id is not null and epa is not null group by all
        union all
        select season,'REC', receiver_player_id, mode(receiver_player_name), mode(posteam), count(*), sum(epa)
          from plays where pass=1 and receiver_player_id is not null and epa is not null group by all""").df()
    q["per_play"] = q.epa / q.n
    # nflverse play-by-play has no receiver on incomplete passes for 2003-2008, so per-target numbers would count
    # completions only. Pass-catcher seasons are used only where most incompletions name a receiver (pass plays
    # for no gain stand in for incompletions: the stored play-by-play has no completion flag).
    cov = con.sql("""select season, avg((receiver_player_id is not null)::int) c from plays
                     where play_type='pass' and passer_player_id is not null and yards_gained=0 group by all""").df()
    bad = sorted(int(x) for x in cov[cov.c < REC_COVERAGE_MIN].season)
    q = q[~((q.role == "REC") & q.season.isin(bad))].reset_index(drop=True)
    q.attrs["rec_excluded"] = bad
    q.attrs["rec_coverage_min"] = round(float(cov[~cov.season.isin(bad)].c.min()), 3) if len(cov) else None
    return q


def players(ps: pd.DataFrame, roster: pd.DataFrame, season: int, last_full: int, eras: list[dict]) -> dict:
    mins = {"QB": 200, "RB": 100, "REC": 50}
    labels = {"QB": "Quarterbacks (per dropback)", "RB": "Running backs (per designed run)", "REC": "Pass catchers (per target)"}
    repeat = []
    att = dict(ps.attrs)
    pos0 = roster.set_index("gsis_id").position.to_dict()
    ps = ps[ps.role.ne("RB") | ps.pid.map(pos0).isin(["RB", "FB"])]
    for role, m in mins.items():
        x = ps[(ps.role == role) & (ps.n >= m) & (ps.season < season) & (ps.season >= 2006)][["season", "pid", "team", "per_play"]].copy()
        # compare each player with his season's league average, so league-wide shifts don't count as "carrying over"
        x["per_play"] = x.per_play - x.groupby("season").per_play.transform("mean")
        y = x.copy()
        y["season"] -= 1
        j = x.merge(y, on=["season", "pid"], suffixes=("", "_next"))
        by_era = []
        for e in eras:
            z = j[(j.season >= e["from"]) & (j.season <= e["to"])]
            if len(z) >= 3:
                by_era.append({"era": e["name"], "pairs": int(len(z)), "r": round(float(z.per_play.corr(z.per_play_next)), 3)})
        same = j[j.team == j.team_next]
        repeat.append({"role": role, "label": labels[role], "pairs": int(len(j)), "r": round(float(j.per_play.corr(j.per_play_next)), 3),
                       "r_same_team": round(float(same.per_play.corr(same.per_play_next)), 3) if len(same) > 40 else None,
                       "r_new_team": round(float(j[j.team != j.team_next].per_play.corr(j[j.team != j.team_next].per_play_next)), 3)
                       if (j.team != j.team_next).sum() > 40 else None,
                       "first_season": int(j.season.min()), "min_plays": m, "by_era": by_era})
    pos = roster.set_index("gsis_id").position.to_dict()
    leaders = {}
    rb_ok = ps.role.ne("RB") | ps.pid.map(pos).isin(["RB", "FB"])   # "running backs" means players listed at RB/FB
    for S in (season, season - 1):
        for role, m in (("QB", 100), ("RB", 50), ("REC", 25)):
            x = ps[(ps.role == role) & (ps.season == S) & (ps.n >= m) & rb_ok].copy()
            if role == "REC":
                x["pos"] = x.pid.map(pos)
            x = x.sort_values("epa", ascending=False)
            leaders[f"{S}_{role}"] = [{"name": r.name, "team": r.team, "plays": int(r.n), "epa": round(float(r.epa), 1),
                                       "per_play": round(float(r.per_play), 3), **({"pos": r.pos} if role == "REC" and isinstance(r.pos, str) else {})}
                                      for r in x.itertuples()]
    # RB workload and efficiency by age (players with 50+ carries)
    born = pd.to_datetime(roster.set_index("gsis_id").birth_date, errors="coerce").dt.year.to_dict()
    r = ps[(ps.role == "RB") & (ps.n >= 50) & (ps.season < season) & (ps.season >= 2006)].copy()
    r["pos"] = r.pid.map(pos)
    r = r[r.pos == "RB"]
    r["age"] = r.season - r.pid.map(born)
    nx = r[["pid", "season", "n", "per_play"]].copy()
    nx["season"] -= 1
    jj = r.merge(nx, on=["pid", "season"], suffixes=("", "_next"))
    ages = []
    for a in range(22, 32):
        z = jj[jj.age == a]
        if len(z) >= 20:
            ages.append({"age": a, "players": int(len(z)), "carries_change": round(float((z.n_next - z.n).mean()), 1),
                         "per_carry_change": round(float((z.per_play_next - z.per_play).mean()), 4)})
    return {"repeat": repeat, "leaders": leaders, "rb_age": ages,
            "rec_excluded": att.get("rec_excluded", []), "rec_coverage_min": att.get("rec_coverage_min")}


# Combine results are not used: nflverse's combine file comes from Pro Football Reference, whose terms forbid this use.


# ------------------------------------------------------------------ refs

def refs(con, g: pd.DataFrame, officials: pd.DataFrame, season: int, last_full: int, iters: int = 1000) -> dict:
    """Crews call games differently; whether any leans home or away; flagged plays that swung games.
    A crew is identified by its referee (the head official), from nflverse's officials file, which is taken
    from the NFL's official game reports. Crews are shown as letters re-assigned every season (A = fewest
    flags), never by name."""
    ref = officials[officials.position == "Referee"].drop_duplicates("game_id").set_index("game_id").official_id
    g = g.assign(referee=g.game_id.map(ref))
    pen = con.sql("""select game_id, penalty_team, penalty_type from pbp where season_type='REG' and penalty=1
                     and penalty_type is not null and season >= 2015""").df()
    gm = g[(g.game_type == "REG") & g.result.notna() & g.referee.notna() & (g.location == "Home") & (g.season >= 2015)][
        ["game_id", "season", "referee", "result", "spread_line", "home_team"]]
    pen = pen.merge(gm[["game_id", "home_team"]], on="game_id")
    pen["home"] = pen.penalty_team == pen.home_team
    agg = pen.groupby("game_id").agg(nflags=("penalty_type", "size"), hflags=("home", "sum"),
                                     hold=("penalty_type", lambda s: s.isin(["Offensive Holding", "Defensive Holding"]).sum()),
                                     rtp=("penalty_type", lambda s: (s == "Roughing the Passer").sum()),
                                     dpi=("penalty_type", lambda s: (s == "Defensive Pass Interference").sum())).reset_index()
    x = gm.merge(agg, on="game_id", how="left").fillna({"nflags": 0, "hflags": 0, "hold": 0, "rtp": 0, "dpi": 0})
    x["hdiff"] = 2 * x.hflags - x.nflags
    x["homewin"] = (x.result > 0).astype(float)
    rng = np.random.default_rng(0)
    win = x[(x.season >= last_full - 3) & (x.season <= last_full)]

    def perm(col):
        by = win.groupby("referee")[col].agg(["mean", "size"])
        by = by[by["size"] >= 30]
        d = win[win.referee.isin(by.index)]
        obs = by["mean"].std()
        sims = np.array([d.assign(referee=rng.permutation(d.referee.values)).groupby("referee")[col].mean().std() for _ in range(iters)])
        return {"crews": int(len(by)), "spread": round(float(obs), 3), "chance_spread": round(float(sims.mean()), 3),
                "p": round(float((sims >= obs).mean()), 4)}
    tests = {("flags" if k == "nflags" else k): perm(k) for k in ("nflags", "hold", "rtp", "dpi", "hdiff", "homewin")}
    yr = x.groupby(["referee", "season"]).agg(n=("nflags", "size"), flags=("nflags", "mean"), hdiff=("hdiff", "mean"), homewin=("homewin", "mean")).reset_index()
    yr = yr[yr.n >= 12]
    nx = yr.copy()
    nx["season"] -= 1
    j = yr.merge(nx, on=["referee", "season"], suffixes=("", "_n"))
    persist = {"pairs": int(len(j)), "flags": round(float(j["flags"].corr(j["flags_n"])), 3), "home_lean": round(float(j.hdiff.corr(j.hdiff_n)), 3),
               "home_win": round(float(j.homewin.corr(j.homewin_n)), 3)}
    crews = {}
    for S in sorted({last_full, season}):
        z = x[x.season == S].groupby("referee").agg(games=("nflags", "size"), flags=("nflags", "mean"), hold=("hold", "mean"),
                                                     rtp=("rtp", "mean"), home_minus_away=("hdiff", "mean")).reset_index()
        z = z[z.games >= (10 if S == last_full else 5)].sort_values("flags").reset_index(drop=True)
        crews[str(S)] = [{"crew": chr(65 + i), "games": int(r.games), "flags": round(float(r["flags"]), 2), "holding": round(float(r.hold), 2),
                          "roughing_passer": round(float(r.rtp), 2), "home_minus_away": round(float(r.home_minus_away), 2)}
                         for i, r in z.iterrows()]
    share = x.groupby("season").apply(lambda z: z.hflags.sum() / z.nflags.sum(), include_groups=False)
    # single accepted flags that swung win probability: only plays wiped out by the penalty, so the swing is the flag alone
    sw = con.sql("""select season, week, game_id, home_team, away_team, posteam, qtr, time, penalty_team, penalty_type, wpa, "desc"
                    from pbp where penalty=1 and play_type='no_play' and wpa is not null and posteam is not null
                    and season_type='REG' and season >= 2015""").df()
    # keep plays the flag wiped out ("No Play"/"NULLIFIED") and pre-snap flags; drop any where something else happened on the play
    action = sw["desc"].str.contains(r"RECOVERED|FUMBLES|INTERCEPTED|TOUCHDOWN|field goal|punts|kicks|pass |up the middle|left end|right end|"
                                     r"left tackle|right tackle|left guard|right guard|scrambles|sacked", case=False, regex=True)
    wiped = sw["desc"].str.contains(r"No Play|NULLIFIED", case=False, regex=True)
    sw = sw[wiped | ~action].copy()
    sw["multi"] = sw["desc"].str.count(r"PENALTY on") > 1   # two or more flags enforced on the same play
    sw["home_change"] = np.where(sw.posteam == sw.home_team, sw.wpa, -sw.wpa)
    sw["swing"] = sw.wpa.abs()
    games = int(con.sql("select count(distinct game_id) from pbp where season_type='REG' and season >= 2015").fetchall()[0][0])
    big = sw.groupby("game_id").swing.max()
    top = sw.sort_values("swing", ascending=False).head(15)
    return {"window": [last_full - 3, last_full], "tests": tests, "persist": persist, "crews": crews,
            "home_flag_share": {str(int(k)): round(float(v), 3) for k, v in share.items()},
            "swings": {"from": 2015, "games": games, "games_20": int((big >= 0.20).sum()), "games_30": int((big >= 0.30).sum()),
                       "flags_10": int((sw.swing >= 0.10).sum()), "flags_10_multi": int(((sw.swing >= 0.10) & sw.multi).sum()),
                       "games_20_multi_only": int((sw[sw.swing >= 0.20].groupby("game_id").multi.all()).sum()),
                       "flags_10_pi": int(((sw.swing >= 0.10) & (sw.penalty_type == "Defensive Pass Interference")).sum()),
                       "top": [{"season": int(r.season), "week": int(r.week), "home": r.home_team, "away": r.away_team, "qtr": int(r.qtr),
                                "time": r.time, "team": r.penalty_team, "penalty": r.penalty_type, "swing": round(float(r.home_change), 3)}
                               for r in top.itertuples()]}}


# ------------------------------------------------------------ tendencies

def tendencies(con, season: int) -> dict | None:
    try:
        con.sql("select 1 from ftn limit 1")
    except Exception:
        return None
    m = con.sql("""select p.season, p.game_id, p.posteam, p.defteam, p.epa, p.qb_dropback, f.is_play_action pa, f.is_screen_pass screen,
                     f.is_rpo rpo, f.is_motion motion, f.n_blitzers blitzers
                   from plays p join ftn f on f.nflverse_game_id = p.game_id and f.nflverse_play_id = p.play_id
                   where p.epa is not null""").df()
    seasons = sorted(m.season.unique())
    if not seasons:
        return None
    S = season if season in seasons else seasons[-1]
    z = m[m.season == S]
    elig = con.sql(f"select count(*) n, count(distinct game_id) g from plays where season={S} and epa is not null").fetchall()[0]
    cov = {"plays": int(len(z)), "eligible_plays": int(elig[0]), "games": int(z.game_id.nunique()) if "game_id" in z else None,
           "eligible_games": int(elig[1])}
    db = z[z.qb_dropback == 1]
    off = z.groupby("posteam").agg(plays=("epa", "size"), motion=("motion", "mean")).join(
        db.groupby("posteam").agg(dropbacks=("epa", "size"), play_action=("pa", "mean"), screen=("screen", "mean"), rpo=("rpo", "mean"),
                                  pa_epa=("epa", lambda s: s[db.loc[s.index, "pa"]].mean()),
                                  other_epa=("epa", lambda s: s[~db.loc[s.index, "pa"].astype(bool)].mean())))
    de = db.groupby("defteam").agg(dropbacks_faced=("epa", "size"), blitz=("blitzers", lambda s: (s > 0).mean()),
                                   blitz_epa=("epa", lambda s: s[db.loc[s.index, "blitzers"] > 0].mean()),
                                   noblitz_epa=("epa", lambda s: s[db.loc[s.index, "blitzers"] == 0].mean()))
    teams = []
    for t in sorted(set(off.index) | set(de.index)):
        o = off.loc[t] if t in off.index else None
        d_ = de.loc[t] if t in de.index else None
        rec = {"team": t}
        if o is not None:
            rec.update({k: round(float(o[k]), 4) for k in ("motion", "play_action", "screen", "rpo", "pa_epa", "other_epa")})
            rec["dropbacks"] = int(o.dropbacks)
        if d_ is not None:
            rec.update({"blitz": round(float(d_.blitz), 4), "blitz_epa": round(float(d_.blitz_epa), 4), "noblitz_epa": round(float(d_.noblitz_epa), 4)})
        teams.append(rec)
    # does a team's play-action edge repeat? first half vs second half of each full season
    league = []
    for s_, y in m[m.qb_dropback == 1].groupby("season"):
        league.append({"season": int(s_), "play_action": round(float(y.pa.mean()), 4),
                       "pa_epa": round(float(y[y.pa.astype(bool)].epa.mean()), 4), "other_epa": round(float(y[~y.pa.astype(bool)].epa.mean()), 4),
                       "blitz": round(float((y.blitzers > 0).mean()), 4)})
    return {"season": int(S), "current": bool(S == season), "coverage": cov, "teams": teams, "league": league}


# -------------------------------------------------------------- quarters

def quarters(con, eras: list[dict], last_full: int) -> dict:
    """Do 'fourth-quarter teams' and 'slow starters' exist? A team's quarter margin minus its average in
    the other quarters, first half of a season vs second half."""
    q = con.sql("""select season, game_id, week, home_team, away_team, qtr, max(total_home_score) hs, max(total_away_score) aws
                   from pbp where season_type='REG' and qtr<=4 group by all""").df().sort_values(["game_id", "qtr"])
    q["hq"] = q.groupby("game_id").hs.diff().fillna(q.hs)
    q["aq"] = q.groupby("game_id").aws.diff().fillna(q.aws)
    q["m"] = q.hq - q.aq
    t = pd.concat([q.assign(team=q.home_team, mg=q.m), q.assign(team=q.away_team, mg=-q.m)])[["season", "week", "team", "qtr", "mg"]]
    t = t[t.season <= last_full].sort_values(["season", "team", "week"])
    t["gn"] = t.groupby(["season", "team", "qtr"]).cumcount()
    t["half"] = np.where(t.gn < t.groupby(["season", "team", "qtr"]).gn.transform("max") / 2 + 0.5, 1, 2)
    s = t.groupby(["season", "team", "qtr", "half"]).mg.mean().unstack(["qtr", "half"])
    rows = {"raw": {}, "relative": {}}
    for Q in range(1, 5):
        rows["raw"][f"Q{Q}"] = round(float(s[(Q, 1)].corr(s[(Q, 2)])), 3)
        others = [o for o in range(1, 5) if o != Q]
        r1 = s[(Q, 1)] - sum(s[(o, 1)] for o in others) / 3
        r2 = s[(Q, 2)] - sum(s[(o, 2)] for o in others) / 3
        rows["relative"][f"Q{Q}"] = round(float(r1.corr(r2)), 3)
    by_era = []
    s2 = s.reset_index()
    for e in eras:
        z = s2[(s2.season >= e["from"]) & (s2.season <= e["to"])]
        if len(z) < 50:
            continue
        r1 = z[(4, 1)] - (z[(1, 1)] + z[(2, 1)] + z[(3, 1)]) / 3
        r2 = z[(4, 2)] - (z[(1, 2)] + z[(2, 2)] + z[(3, 2)]) / 3
        f1 = z[(1, 1)] - (z[(2, 1)] + z[(3, 1)] + z[(4, 1)]) / 3
        f2 = z[(1, 2)] - (z[(2, 2)] + z[(3, 2)] + z[(4, 2)]) / 3
        by_era.append({"era": e["name"], "team_seasons": int(len(z)), "closer": round(float(r1.corr(r2)), 3), "slow_start": round(float(f1.corr(f2)), 3)})
    return {"from": int(t.season.min()), "to": last_full, "team_seasons": int(len(s)), **rows, "by_era": by_era}


def wp_charts(con, season: int) -> dict:
    """Home win probability through every finished game this season (one point per ~30 seconds of game
    clock, overtime included), plus the three plays that moved it most ('where it turned')."""
    w = con.sql(f"""select game_id, season_type, play_id, qtr, quarter_seconds_remaining qs, home_wp, wpa, posteam, home_team, "desc" d
                   from pbp where season={season} and home_wp is not null and qtr is not null and quarter_seconds_remaining is not null order by game_id, play_id""").df()
    out = {}
    for gid, z in w.groupby("game_id"):
        ot = 900 if (z.season_type == "POST").any() else 600   # regular-season overtime is 10 minutes (since 2017)
        el = np.where(z.qtr <= 4, (z.qtr - 1) * 900 + (900 - z.qs), 3600 + (z.qtr - 5) * ot + (ot - z.qs.clip(upper=ot)))
        z = z.assign(el=el, b=el // 30)
        keep = set(z.drop_duplicates("b", keep="last").index) | {z.home_wp.idxmax(), z.home_wp.idxmin()}
        pts = z.loc[sorted(keep)]
        key = z.dropna(subset=["wpa"]).assign(s=lambda q: q.wpa.abs()).sort_values("s", ascending=False).head(3)
        out[gid] = {"wp": [[int(r.el), round(float(r.home_wp), 3)] for r in pts.itertuples()],
                    "key": [{"el": int(r.el), "wp": round(float(min(1, max(0, r.home_wp + (r.wpa if r.posteam == r.home_team else -r.wpa)))), 3), "play_id": int(r.play_id), "qtr": int(r.qtr), "clock": f"{int(r.qs) // 60}:{int(r.qs) % 60:02d}", "team": r.posteam,
                             "home_change": round(float(r.wpa if r.posteam == r.home_team else -r.wpa), 3),
                             "play": str(r.d)[:220]} for r in key.sort_values("el").itertuples()]}
    return out


# ---------------------------------------------------------------- market

def market(g: pd.DataFrame, eras: list[dict]) -> dict:
    """How the closing lines did: who covers, overs, by situation and era. A scorecard, not picks."""
    x = g[(g.game_type == "REG") & g.result.notna() & g.spread_line.notna() & g.total_line.notna()].copy()
    x["cover"] = np.sign(x.result - x.spread_line)          # +1 home covers, -1 away covers, 0 push
    x["ou"] = np.sign(x.total - x.total_line)
    x["prime"] = x.gametime.fillna("") >= "19:00"   # kickoff 7 p.m. ET or later, as recorded in the schedule

    def rate(z, col):
        z = z[z[col] != 0]
        k, n = int((z[col] > 0).sum()), int(len(z))
        se = (0.25 / n) ** 0.5 if n else 0
        z_ = 2.73   # 95% range widened for 8 situations tested at once (Bonferroni)
        return {"games": n, "share": round(k / n, 4) if n else None, "lo": round(k / n - z_ * se, 4) if n else None,
                "hi": round(k / n + z_ * se, 4) if n else None}

    sits = [("Home team covers the spread", x, "cover"), ("Home underdog covers", x[(x.spread_line < 0) & (x.location == "Home")], "cover"),
            ("Home favorite of 10+ covers", x[(x.spread_line >= 10) & (x.location == "Home")], "cover"), ("Over hits", x, "ou"),
            ("Over hits, night games (7 p.m. ET or later)", x[x.prime], "ou"), ("Over hits, division games", x[x.div_game == 1], "ou"),
            ("Over hits, outdoors with 15+ mph wind", x[(x.wind >= 15) & (x.kind == "outdoor")], "ou"),
            ("Over hits, outdoors at 32°F or colder", x[(x.temp <= 32) & (x.kind == "outdoor")], "ou")]
    rows = []
    for name, z, col in sits:
        r = {"situation": name, **rate(z, col), "by_era": []}
        for e in eras:
            ze = z[(z.season >= e["from"]) & (z.season <= e["to"])]
            if len(ze) >= 30:
                r["by_era"].append({"era": e["name"], **rate(ze, col)})
        rows.append(r)
    outd = x[x.kind == "outdoor"]
    recent = outd[outd.season >= 2020]
    return {"from": int(x.season.min()), "to": int(x.season.max()), "games": int(len(x)), "situations": rows,
            "weather_missing_since_2020": round(float(recent.wind.isna().mean()), 3) if len(recent) else None,
            "weather_missing_by_season": {str(int(k)): [int(v.wind.isna().sum()), int(len(v))] for k, v in recent.groupby("season")},
            "spread_miss": round(float((x.result - x.spread_line).abs().mean()), 2),
            "total_miss": round(float((x.total - x.total_line).abs().mean()), 2),
            "margin_3": round(float((x.result.abs() == 3).mean()), 4), "margin_7": round(float((x.result.abs() == 7).mean()), 4)}
