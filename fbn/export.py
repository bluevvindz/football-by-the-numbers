"""Write the public files the site reads (data/public/v1/*.json) and keep the live prediction log.

The live log is the honest half of the scorecard: each game's probability is recorded on every run
until kickoff and frozen from then on, so the 'since launch' record is made only of predictions that
were public before the game started."""
from __future__ import annotations

import datetime as dt
import json
from zoneinfo import ZoneInfo

import pandas as pd

from fbn.core import public_dir, utcnow

ATTRIBUTION = ("Play-by-play, schedules, scores and player IDs: nflverse (CC BY 4.0). "
               "Play types (play action, screens, RPOs, motion, blitzes): FTN Data via nflverse (CC BY-SA 4.0). "
               "Contracts: OverTheCap via nflverse. Not affiliated with the NFL or any team.")
ET = ZoneInfo("America/New_York")


def _write(name: str, obj) -> None:
    p = public_dir() / name
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, separators=(",", ":"), default=str, allow_nan=False))
    tmp.replace(p)


def kickoff(day: str, time: str | None) -> dt.datetime:
    hh, mm = (time or "13:00").split(":")[:2]
    return dt.datetime.fromisoformat(day).replace(hour=int(hh), minute=int(mm), tzinfo=ET)


def update_log(d: pd.DataFrame, season: int, now: dt.datetime | None = None) -> dict:
    """Record pre-kickoff probabilities; score the ones whose games have finished."""
    now = now or utcnow()
    path = public_dir() / "predictions.json"
    log = json.loads(path.read_text()) if path.exists() else {"started": now.isoformat(), "games": {}}
    for r in d[d.season == season].itertuples():
        if pd.isna(r.p_model):
            continue
        k = kickoff(str(r.gameday), r.gametime)
        rec = log["games"].get(r.game_id)
        if pd.isna(r.result) and now < k:
            log["games"][r.game_id] = {"home": r.home_team, "away": r.away_team, "week": int(r.week), "kickoff": k.isoformat(),
                                       "p_home": round(float(r.p_model), 4), "logged_at": now.isoformat(),
                                       "p_market": None}   # market odds are added only after the game, never shown before kickoff
        elif rec and not pd.isna(r.result) and "result" not in rec:
            rec["result"] = int(r.result)
            if rec.get("p_market") is None and not pd.isna(r.p_market):
                rec["p_market"] = round(float(r.p_market), 4)   # closing line, known only after the log froze ours
    scored = [g for g in log["games"].values() if "result" in g and g["result"] != 0]
    summary = {"games": len(scored), "right": sum((g["p_home"] > 0.5) == (g["result"] > 0) for g in scored)}
    mk = [g for g in scored if g.get("p_market") is not None]
    summary.update({"market_games": len(mk), "market_right": sum((g["p_market"] > 0.5) == (g["result"] > 0) for g in mk),
                    "model_right_same_games": sum((g["p_home"] > 0.5) == (g["result"] > 0) for g in mk)})
    log["summary"] = summary
    _write("predictions.json", log)
    return summary


def export(res: dict) -> dict:
    d = res.pop("_frame")
    season = res["meta"]["season"]
    res["live"] = update_log(d, season)
    res["meta"]["attribution"] = ATTRIBUTION
    wp = res.pop("wp")
    _write("site.json", {k: v for k, v in res.items()})
    _write("wp.json", wp)
    return {"files": ["site.json", "wp.json", "predictions.json"], "games_logged": res["live"]["games"]}


def write_status(report: dict) -> None:
    status = {k: report.get(k) for k in ("run_at", "status", "gate", "published", "failed_sources", "stale")}
    status["sources"] = {k: {kk: v.get(kk) for kk in ("status", "rows")} for k, v in (report.get("ingest") or {}).items()}
    (public_dir() / "status.json").write_text(json.dumps(status, indent=2, default=str))
