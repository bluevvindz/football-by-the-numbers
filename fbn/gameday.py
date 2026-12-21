"""Data for the interactive game-day views: the luck field, matchup cards, "You're the coach" and the playoff race.

Team ratings are ours (0-99, 75 = league average), built from the same model the scorecard grades.
Colours and logo URLs come from the nflverse teams table; logos are only shown when the site's LOGOS flag is on.
"""
from __future__ import annotations

import math
import random
import statistics as st

import pandas as pd

from fbn import load, venues

HIST_FROM = 2018        # "You're the coach" compares against every similar fourth down since this season
MIN_N = 40   # plays per option before an option is shown or graded
MAX_COACH = 15


def _z(vals: dict) -> dict:
    m, s = st.mean(vals.values()), st.pstdev(vals.values()) or 1.0
    return {k: (v - m) / s for k, v in vals.items()}


def _rate(vals: dict) -> dict:
    return {k: max(55, min(99, round(75 + 8 * v))) for k, v in _z(vals).items()}


def splits(con, season: int) -> dict:
    df = con.sql(f"""select posteam t, 'off' side, avg(case when pass=1 then epa end) p, avg(case when rush=1 then epa end) r
                     from plays where season={season} and epa is not null group by all
                     union all
                     select defteam t, 'def' side, avg(case when pass=1 then epa end) p, avg(case when rush=1 then epa end) r
                     from plays where season={season} and epa is not null group by all""").df()
    out: dict = {}
    for r in df.itertuples():
        o = out.setdefault(r.t, {})
        if r.side == "off":
            o["pass_epa"], o["run_epa"] = float(r.p), float(r.r)
        else:
            o["pass_def"], o["run_def"] = float(r.p), float(r.r)
    return out


def net_by_week(con, season: int) -> dict:
    """Cumulative points added per play, offence minus defence allowed, through each week."""
    df = con.sql(f"""with o as (select posteam t, week, sum(epa) e, count(*) n from plays where season={season} and epa is not null group by all),
                          d as (select defteam t, week, sum(epa) e, count(*) n from plays where season={season} and epa is not null group by all)
                     select o.t, o.week, o.e oe, o.n on_, d.e de, d.n dn from o join d using (t, week) order by o.t, o.week""").df()
    out: dict = {}
    for t, x in df.groupby("t"):
        x = x.sort_values("week")
        oe, on, de, dn = x.oe.cumsum(), x.on_.cumsum(), x.de.cumsum(), x.dn.cumsum()
        out[t] = {str(int(w)): round(float(a / b - c / e), 4) for w, a, b, c, e in zip(x.week, oe, on, de, dn)}
    return out


def coach(con, season: int, games: list, kinds: dict | None = None) -> list:
    """Real fourth downs from this season, each with how go / punt / field goal did in similar spots since 2015."""
    base = """select season, game_id, play_id, game_seconds_remaining gsr, week, home_team, away_team, posteam, defteam, qtr, time,
                ydstogo, yardline_100 yl, wp, wpa,
                case when play_type in ('pass','run') then 'go' when play_type='punt' then 'punt' when play_type='field_goal' then 'fg' end ch,
                fourth_down_converted conv, field_goal_result fgr, "desc" d,
                posteam_score ps, defteam_score ds, posteam_timeouts_remaining pto, defteam_timeouts_remaining dto, fg_prob, drive,
                drive_start_yard_line dsl
              from pbp where season_type='REG' and down=4 and play_type in ('pass','run','punt','field_goal')
                and coalesce(qb_kneel,0)=0 and wp is not null and wpa is not null and posteam_score is not null"""
    hist = con.sql(base + f" and season between {HIST_FROM} and {season - 1}").df()
    cur = con.sql(base + f" and season={season} and qtr>=2 and wp between .15 and .85 and yl between 8 and 85").df()
    if not len(hist) or not len(cur):
        return []
    for df in (hist, cur):
        df["diff"] = df.ps - df.ds
        df["sb"] = pd.cut(df["diff"], [-99, -9, -1, 0, 8, 99], labels=False)

    # make rate by kick distance (yard line + 18), all tries since HIST_FROM: the narrow "similar spot" sample
    # over-represents strong-legged kickers in good conditions, so it overstates long kicks
    fgs = hist[hist.ch == "fg"]
    fg_rate = {}
    for dist in range(18, 75):
        z = fgs[(fgs.yl + 18 - dist).abs() <= 2]
        if len(z) >= 30:
            fg_rate[dist] = (round(float((z.fgr == "made").mean()), 3), int(len(z)))

    def similar(r) -> dict:
        tol = 0 if r.ydstogo <= 2 else 1
        h = hist[hist.ydstogo.between(r.ydstogo - tol, r.ydstogo + tol) & hist.yl.between(r.yl - 6, r.yl + 6)
                 & hist.wp.between(r.wp - .12, r.wp + .12) & ((hist.qtr >= 4) == (r.qtr >= 4)) & ((hist.qtr >= 5) == (r.qtr >= 5))
                 & (hist.sb == r.sb)]
        if r.qtr >= 4:   # late in a game the clock matters: within 3 minutes of game time
            h = h[(h.gsr - r.gsr).abs() <= 180]
        out = {}
        for c in ("go", "punt", "fg"):
            z = h[h.ch == c]
            if len(z) >= MIN_N:
                o = {"n": int(len(z)), "wpa": round(float(z.wpa.mean()), 4), "se": round(float(z.wpa.std() / len(z) ** .5), 4)}
                if c == "go":
                    o["conv"] = round(float(z.conv.mean()), 3)
                if c == "fg":
                    dist = int(r.yl) + 18
                    if dist not in fg_rate:
                        continue
                    o["made"], o["made_n"] = fg_rate[dist]
                out[c] = o
        return out

    sits, seen = [], set()
    for r in cur.sample(frac=1, random_state=3).itertuples():
        if r.game_id in seen:
            continue
        s = similar(r)
        # the realistic options must all have history, so a missing one never loses by default:
        # going for it always; in field goal range (35 yards or less to go) the kick; beyond it the punt
        need = {"go", "fg"} if r.yl <= 35 else {"go", "punt"} if r.yl > 47 else {"go", "fg", "punt"}
        if not need <= set(s):
            continue
        sits.append({"game": r.game_id, "week": int(r.week), "home": r.home_team, "away": r.away_team, "off": r.posteam, "def": r.defteam,
                     "qtr": int(r.qtr), "time": r.time, "togo": int(r.ydstogo), "yl": int(r.yl), "wp": round(float(r.wp), 3), "called": r.ch,
                     "result_wpa": round(float(r.wpa), 3), "desc": r.d, "hist": s, "best": max(s, key=lambda k: s[k]["wpa"]),
                     "_r": r})
        seen.add(r.game_id)
        if len(sits) >= 200:
            break

    def bucket(s):
        return (0 if s["togo"] <= 1 else 1 if s["togo"] <= 3 else 2 if s["togo"] <= 5 else 3, 0 if s["yl"] >= 50 else 1 if s["yl"] >= 30 else 2)

    def sig(s):
        v = sorted(s["hist"].values(), key=lambda o: -o["wpa"])
        return v[0]["wpa"] - v[1]["wpa"] > 1.96 * (v[0]["se"] ** 2 + v[1]["se"] ** 2) ** .5

    sits.sort(key=lambda s: not sig(s))   # gradeable situations first, then close calls
    pick, used = [], set()
    for s in sits:
        if bucket(s) not in used:
            pick.append(s)
            used.add(bucket(s))
    for s in sits:
        if len(pick) >= MAX_COACH:
            break
        if s not in pick and sum(1 for p in pick if p["best"] == s["best"]) < 8:
            pick.append(s)
    random.Random(5).shuffle(pick)

    kick = con.sql(f"""select posteam, kicker_player_name k, count(*) att, sum((field_goal_result='made')::int) made,
                         max(case when field_goal_result='made' then kick_distance end) long
                       from pbp where season={season} and season_type='REG' and field_goal_attempt=1 group by all""").df()

    def rec(t, wk):
        w = l_ = ti = 0
        for g in games:
            if g[0] < wk and g[3] is not None and t in (g[1], g[2]):
                m = (g[3] - g[4]) * (1 if g[1] == t else -1)
                w += m > 0
                l_ += m < 0
                ti += m == 0
        return f"{w}-{l_}" + (f"-{ti}" if ti else "")

    out = []
    for s in pick:
        r = s.pop("_r")
        dr = con.sql(f"""select count(*) n, sum(coalesce(yards_gained,0)) y from pbp where game_id='{r.game_id}' and drive={int(r.drive)}
                         and play_id<{int(r.play_id)} and (pass=1 or rush=1)""").fetchall()[0]
        k = kick[kick.posteam == s["off"]].sort_values("att", ascending=False)
        k = k.iloc[0] if len(k) else None
        s.update({"score_off": int(r.ps), "score_def": int(r.ds), "to_off": int(r.pto), "to_def": int(r.dto), "fg_dist": s["yl"] + 18,
                  "drive_plays": int(dr[0]), "drive_yards": int(dr[1] or 0),
                  "drive_start": None if pd.isna(r.dsl) else r.dsl, "rec_off": rec(s["off"], s["week"]), "rec_def": rec(s["def"], s["week"]),
                  "kicker": None if k is None else k.k, "k_made": None if k is None else int(k.made), "k_att": None if k is None else int(k.att),
                  "k_long": None if k is None or pd.isna(k.long) else int(k.long),
                  "stadium": (kinds or {}).get(r.game_id, (None, None))[0], "kind": (kinds or {}).get(r.game_id, (None, None))[1]})
        out.append(s)
    return out


def _kinds(season: int) -> dict:
    g = load.schedules()
    p = venues.place(g[g.season == season])
    return {r.game_id: (r.stadium, r.kind) for r in p.itertuples()}


def build(con, res: dict, season: int) -> dict:
    M = res["model"]
    S = {t["team"]: t for t in res["teams"]["standings"]}
    raw = load.small("teams").set_index("team_abbr")
    sp = splits(con, season)
    teams = [t["team"] for t in res["teams"]["list"]]
    have = [t for t in teams if t in sp and {"pass_epa", "run_epa", "pass_def", "run_def"} <= set(sp[t])]
    strength = {t: M["coef"]["logit_elo"] * ((M["elo"][t] - 1500) / 400 * math.log(10)) + M["coef"]["epa_diff"] * M["epa"][t] for t in teams}
    R = {"ovr": _rate(strength), "off": _rate({t: S[t]["off_epa"] for t in teams}), "def": _rate({t: -S[t]["def_epa"] for t in teams})}
    if len(have) == len(teams):
        R |= {"pass": _rate({t: sp[t]["pass_epa"] for t in teams}), "run": _rate({t: sp[t]["run_epa"] for t in teams}),
              "pdef": _rate({t: -sp[t]["pass_def"] for t in teams}), "rdef": _rate({t: -sp[t]["run_def"] for t in teams})}
    games = [[g["week"], g["home"], g["away"], g["home_score"], g["away_score"], round(g["p_home"], 3)] for g in res["games"] if g["type"] == "REG"]
    out_teams = []
    for t in res["teams"]["list"]:
        c, s = t["team"], S[t["team"]]
        rr = raw.loc[c] if c in raw.index else None
        out_teams.append({**t, **{k: R[k][c] for k in R}, "w": s["w"], "l": s["l"], "tie": s["t"], "pf": s["pf"], "pa": s["pa"],
                          "xw": s["expected_wins"], "over": s["over"], "cw": s["close_w"], "cl": s["close_l"],
                          "playoffs": res["sim"]["teams"][c]["playoffs"],
                          "c1": None if rr is None else rr.team_color, "c2": None if rr is None else rr.team_color2,
                          "logo": None if rr is None else rr.team_logo_espn})
    return {"meta": {k: res["meta"][k] for k in ("season", "last_game_date", "next_week")},
            "teams": out_teams, "games": games, "net": net_by_week(con, season),
            "model": {k: M[k] for k in ("coef", "elo", "epa", "hfa_elo")},
            "coach": coach(con, season, games, _kinds(season)), "coach_from": HIST_FROM,
            "lucky": res["luck"]["close"]["lucky"], "score": res["scorecard"]["overall"]}
