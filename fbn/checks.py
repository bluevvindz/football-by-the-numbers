"""Publish gate: checks that block publishing when the numbers disagree with themselves or a second
source. A failure keeps the last good data and site live and opens an alert."""
from __future__ import annotations

import datetime as dt

import pandas as pd

from fbn import load


def run(res: dict, offline: bool = False) -> list[str]:
    p: list[str] = []
    st = res["teams"]["standings"]
    if len(st) != 32:
        p.append(f"standings: {len(st)} teams, expected 32")
    w = sum(t["w"] for t in st)
    l_ = sum(t["l"] for t in st)
    if w != l_:
        p.append(f"standings: {w} wins but {l_} losses")
    # second source: final scores from play-by-play (NFL gamebook) vs the schedule file
    if not offline:
        con = load.connect()
        season = res["meta"]["season"]
        pb = con.sql(f"""select game_id, max(total_home_score) h, max(total_away_score) a from pbp where season={season}
                         and season_type='REG' group by 1""").df()
        g = pd.DataFrame(res["games"])
        g = g[g.home_score.notna()].merge(pb, on="game_id", how="left")
        bad = g[(g.h != g.home_score) | (g.a != g.away_score)]
        if len(bad) > 0:
            p.append(f"scores: {len(bad)} games where play-by-play and the schedule disagree, e.g. {bad.game_id.iloc[0]}")
    sc = res["scorecard"]["overall"]
    if not 0.58 <= sc["model"]["accuracy"] <= 0.72:
        p.append(f"model accuracy {sc['model']['accuracy']} outside the plausible 58-72% band")
    if not 0.60 <= sc["market"]["accuracy"] <= 0.74:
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
