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
               "Referee assignments: NFL game reports via nflverse. "
               "Kickoff weather: Open-Meteo.com (CC BY 4.0). Not affiliated with the NFL or any team.")
ET = ZoneInfo("America/New_York")


_STAGED: list = []


def _write(name: str, obj) -> None:
    """Stage a file; nothing replaces the live files until every file of the run has been written (_commit)."""
    p = public_dir() / name
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, separators=(",", ":"), default=str, allow_nan=False))
    _STAGED.append((tmp, p))


def _commit() -> None:
    for tmp, p in _STAGED:
        tmp.replace(p)
    _STAGED.clear()


def kickoff(day: str, time) -> dt.datetime | None:
    """Scheduled kickoff in US Eastern time, or None when the schedule has no usable time yet (TBD/blank):
    such games are not logged until a real kickoff time appears."""
    if time is None or (isinstance(time, float) and time != time) or ":" not in str(time):
        return None
    try:
        hh, mm = str(time).split(":")[:2]
        return dt.datetime.fromisoformat(str(day)).replace(hour=int(hh), minute=int(mm), tzinfo=ET)
    except ValueError:
        return None


def read_log() -> dict | None:
    """The prediction log as last published, or None before the first run."""
    path = public_dir() / "predictions.json"
    return json.loads(path.read_text()) if path.exists() else None


def update_log(d: pd.DataFrame, season: int, now: dt.datetime | None = None, write: bool = True) -> tuple[dict, dict]:
    """Two separate steps.
    Forecast: before kickoff, append our probability whenever it changes (with the time this pipeline made it).
    The pick that counts is the last one made before the scheduled kickoff; it is never edited afterward.
    Settlement: after the game, record the final result (corrected if the source later corrects it) and the
    market's probability whenever it becomes available. Covers every season from `season` on, so next season's
    opening games are logged even while the site still shows last season."""
    now = now or utcnow()
    path = public_dir() / "predictions.json"
    log = json.loads(path.read_text()) if path.exists() else {"started": now.isoformat(), "games": {}}
    no_time = 0
    for r in d[d.season >= season].itertuples():
        rec = log["games"].get(r.game_id)
        if pd.isna(r.result):
            if pd.isna(r.p_model):
                continue
            k = kickoff(str(r.gameday), r.gametime)
            if k is None:
                no_time += 1
                continue
            if now >= k:
                continue   # too late: whatever was logged before kickoff stands
            p = round(float(r.p_model), 4)
            if rec is None:
                rec = log["games"][r.game_id] = {"home": r.home_team, "away": r.away_team, "season": int(r.season),
                                                 "week": int(r.week), "versions": [], "p_market": None}
            if "result" in rec:
                continue
            if "versions" not in rec:   # log written before version history existed
                rec["versions"] = [[rec["logged_at"], rec["p_home"]]] if "p_home" in rec else []
            rec["kickoff"] = k.isoformat()   # follows a rescheduled kickoff
            if not rec["versions"] or rec["versions"][-1][1] != p:
                rec["versions"].append([now.isoformat(), p])
            rec["p_home"], rec["logged_at"] = p, rec["versions"][-1][0]
        elif rec is not None and "p_home" in rec:
            res = int(r.result)
            if rec.get("result") != res:
                if "result" in rec:
                    rec.setdefault("corrections", []).append([now.isoformat(), rec["result"], res])
                rec["result"] = res
            if rec.get("p_market") is None and not pd.isna(r.p_market):
                rec["p_market"] = round(float(r.p_market), 4)   # added only after the game; never shown before kickoff
    scored = [g for g in log["games"].values() if "result" in g and g["result"] != 0]
    summary = {"games": len(scored), "right": sum((g["p_home"] > 0.5) == (g["result"] > 0) for g in scored),
               "logged": len(log["games"]), "waiting_for_kickoff_time": no_time, "started": log.get("started")}
    mk = [g for g in scored if g.get("p_market") is not None and abs(g["p_market"] - 0.5) > 1e-9]
    if mk:
        summary.update({"market_games": len(mk), "market_right": sum((g["p_market"] > 0.5) == (g["result"] > 0) for g in mk),
                        "model_right_same_games": sum((g["p_home"] > 0.5) == (g["result"] > 0) for g in mk)})
    log["summary"] = summary
    if write:
        _write("predictions.json", log)
    return summary, log


def export(res: dict) -> dict:
    d = res.pop("_frame")
    season = res["meta"]["season"]
    if "_log" in res:   # computed before the publish gate, which checked it against the published log
        res["live"], log = res.pop("_log")
        _write("predictions.json", log)
    else:
        res["live"], log = update_log(d, season)
    # finished games show the pick we logged before kickoff, not today's recomputed number
    for gm in res["games"]:
        rec = log["games"].get(gm["game_id"])
        if gm["home_score"] is not None and rec and "p_home" in rec:
            gm["p_home"], gm["p_logged"] = rec["p_home"], True
    res["meta"]["attribution"] = ATTRIBUTION
    wp = res.pop("wp")
    gd = res.pop("gameday")
    _write("site.json", {k: v for k, v in res.items()})
    _write("wp.json", wp)
    _write("gameday.json", gd)
    _commit()
    return {"files": ["site.json", "wp.json", "gameday.json", "predictions.json"], "games_logged": res["live"]["games"]}


def write_status(report: dict) -> None:
    status = {k: report.get(k) for k in ("run_at", "status", "gate", "published", "failed_sources", "stale")}
    status["sources"] = {k: {kk: v.get(kk) for kk in ("status", "rows")} for k, v in (report.get("ingest") or {}).items()}
    (public_dir() / "status.json").write_text(json.dumps(status, indent=2, default=str))
