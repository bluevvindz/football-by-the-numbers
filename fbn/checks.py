"""Publish gate: checks that block publishing when the numbers disagree with themselves or a second
source. A failure keeps the last good data and site live and opens an alert."""
from __future__ import annotations

import datetime as dt

import pandas as pd

from fbn import load
from fbn.core import public_dir


def run(res: dict, offline: bool = False) -> list[str]:
    p: list[str] = []
    st = res["teams"]["standings"]
    if len(st) != 32:
        p.append(f"standings: {len(st)} teams, expected 32")
    if res["meta"]["through_week"] and any(g["week"] < res["meta"]["through_week"] and g["home_score"] is None and g["type"] == "REG"
                                           for g in res["games"]):
        early = [g for g in res["games"] if g["week"] < res["meta"]["through_week"] and g["home_score"] is None and g["type"] == "REG"]
        if any(g["day"] <= str(dt.date.today()) for g in early):
            p.append(f"schedule: {len(early)} games from before week {res['meta']['through_week']} have no score, e.g. {early[0]['game_id']}")

    w = sum(t["w"] for t in st)
    l_ = sum(t["l"] for t in st)
    if w != l_:
        p.append(f"standings: {w} wins but {l_} losses")
    # second source: final scores from play-by-play (NFL gamebook) vs the schedule file
    if not offline:
        con = load.connect()
        season = res["meta"]["season"]
        pb = con.sql(f"""select game_id, max(total_home_score) h, max(total_away_score) a from pbp where season={season}
                         group by 1""").df()   # regular season and playoffs alike, joined on the game id
        g = pd.DataFrame(res["games"])
        g = g[g.home_score.notna()].merge(pb, on="game_id", how="left")
        old = pd.to_datetime(g.day).dt.date <= dt.date.today() - dt.timedelta(days=3)
        nopbp = g[g.h.isna() & old]
        if len(nopbp):
            p.append(f"play-by-play missing for {len(nopbp)} finished games older than 3 days, e.g. {nopbp.game_id.iloc[0]}")
        bad = g[g.h.notna() & ((g.h != g.home_score) | (g.a != g.away_score))]
        if len(bad) > 0:
            p.append(f"scores: {len(bad)} games where play-by-play and the schedule disagree, e.g. {bad.game_id.iloc[0]}")
        # a game that should be over but has no score is a hole in the data, not an upcoming game
        sch = load.schedules()
        due = sch[(sch.season >= season) & sch.result.isna() & (pd.to_datetime(sch.gameday).dt.date <= dt.date.today() - dt.timedelta(days=2))]
        if len(due):
            p.append(f"schedule: {len(due)} games dated 2+ days ago have no final score, e.g. {due.game_id.iloc[0]} on {due.gameday.iloc[0]}")
    # finished games never disappear between runs
    prev = public_dir() / "site.json"
    if prev.exists():
        try:
            import json
            old_ids = {x["game_id"] for x in json.loads(prev.read_text()).get("games", []) if x.get("home_score") is not None}
            now_ids = {x["game_id"] for x in res["games"] if x["home_score"] is not None}
            gone = old_ids - now_ids
            if gone and json.loads(prev.read_text())["meta"]["season"] == res["meta"]["season"]:
                p.append(f"games: {len(gone)} finished games from the last published run are gone, e.g. {sorted(gone)[0]}")
        except (ValueError, KeyError):
            pass
    sc = res["scorecard"]["overall"]
    if not 0.58 <= sc["model"]["accuracy"] <= 0.72:
        p.append(f"model accuracy {sc['model']['accuracy']} outside the plausible 58-72% band")
    if "market" in sc and not 0.60 <= sc["market"]["accuracy"] <= 0.74:
        p.append(f"market accuracy {sc['market']['accuracy']} outside the plausible 60-74% band")
    for b in res["scorecard"]["calibration"]:
        if b["games"] >= 300 and abs(b["predicted"] - b["actual"]) > 0.07:
            p.append(f"calibration: bin {b['bin']} predicts {b['predicted']} but {b['actual']} happened")
    for gm in res["games"]:
        if gm["home_score"] is None and not 0.02 < gm["p_home"] < 0.98:
            p.append(f"game {gm['game_id']}: probability {gm['p_home']} is implausible")
    if res["sim"]:
        for c in ("AFC", "NFC"):
            teams = [t["team"] for t in res["teams"]["list"] if t["conf"] == c]
            tot = sum(res["sim"]["teams"][t]["playoffs"] for t in teams)
            dv = sum(res["sim"]["teams"][t]["division"] for t in teams)
            if abs(tot - 7) > 0.01 or abs(dv - 4) > 0.01:
                p.append(f"simulation: {c} playoff spots sum to {tot:.3f}, division titles to {dv:.3f}")
    # freshness in season: the last game should be recent (September to early February)
    if not offline and not res["meta"]["regular_season_done"]:
        last = dt.date.fromisoformat(res["meta"]["last_game_date"])
        if (dt.date.today() - last).days > 12:
            p.append(f"freshness: last game in the data is {last}, more than 12 days ago mid-season")
    return p


def frozen_log(old: dict | None, new: dict, had_site: bool = False, now: dt.datetime | None = None) -> list[str]:
    """The prediction log is append-only: a pick made before kickoff is never edited afterward.

    `old` is the log as last published, `new` the log this run would publish. Fails when a logged game
    disappears, when the pick, its time or its version history changes for a game whose kickoff has
    passed (or that has a result), when an open game's history is rewritten instead of extended, or when
    a market probability already recorded changes. Result corrections are allowed but must be logged.
    A game moved to a later kickoff before it was played (a postponement) reopens, append-only.
    `now` must be the time the new log was built with."""
    p: list[str] = []
    if old is None:
        if had_site:
            p.append("predictions: the published prediction log is missing although the site has published before")
        return p
    if old.get("started") != new.get("started"):
        p.append(f"predictions: log start changed from {old.get('started')} to {new.get('started')}")
    now = now or dt.datetime.now(dt.UTC)
    ng = new.get("games", {})
    for gid, o in old.get("games", {}).items():
        n = ng.get(gid)
        if n is None:
            p.append(f"predictions: logged game {gid} disappeared from the log")
            continue
        ko = o.get("kickoff")
        nko = n.get("kickoff")
        postponed = "result" not in o and ko and nko and nko != ko and dt.datetime.fromisoformat(nko) > now
        frozen = not postponed and ("result" in o or (ko is not None and dt.datetime.fromisoformat(ko) <= now))
        ov, nv = o.get("versions", []), n.get("versions", [])
        if frozen:
            changed = [k for k in ("p_home", "logged_at", "kickoff") if o.get(k) != n.get(k)]
            if ov != nv:
                changed.append("versions")
            if changed:
                p.append(f"predictions: frozen pick for {gid} changed after kickoff ({', '.join(changed)})")
        elif nv[:len(ov)] != ov:
            p.append(f"predictions: version history of {gid} was rewritten, not extended")
        if o.get("p_market") is not None and n.get("p_market") != o.get("p_market"):
            p.append(f"predictions: recorded market probability for {gid} changed")
        if "result" in o and n.get("result") != o["result"] and len(n.get("corrections", [])) <= len(o.get("corrections", [])):
            p.append(f"predictions: result of {gid} changed without a logged correction")
    return p
