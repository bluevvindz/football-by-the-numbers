"""The prediction log is append-only: a pick made before kickoff can never change afterward."""
import copy
import datetime as dt

import pandas as pd

from fbn import checks, export

NOW = dt.datetime(2026, 12, 14, 20, 0, tzinfo=dt.UTC)
PAST = "2026-12-14T13:00:00-05:00"     # 18:00 UTC, before NOW
FUTURE = "2026-12-21T13:00:00-05:00"


def log():
    return {"started": "2026-09-01T00:00:00+00:00", "games": {
        "played": {"home": "BUF", "away": "MIA", "kickoff": PAST, "versions": [["2026-12-10T00:00:00+00:00", 0.61]],
                   "p_home": 0.61, "logged_at": "2026-12-10T00:00:00+00:00", "p_market": None},
        "open": {"home": "KC", "away": "DEN", "kickoff": FUTURE, "versions": [["2026-12-14T00:00:00+00:00", 0.55]],
                 "p_home": 0.55, "logged_at": "2026-12-14T00:00:00+00:00", "p_market": None},
    }}


def test_unchanged_and_extended_logs_pass():
    old, new = log(), log()
    new["games"]["open"]["versions"].append(["2026-12-14T19:00:00+00:00", 0.57])
    new["games"]["open"].update(p_home=0.57, logged_at="2026-12-14T19:00:00+00:00")
    new["games"]["played"].update(result=3, p_market=0.58)
    assert checks.frozen_log(old, new, now=NOW) == []


def test_frozen_pick_cannot_change():
    old, new = log(), log()
    new["games"]["played"]["p_home"] = 0.7
    new["games"]["played"]["versions"][-1][1] = 0.7
    assert any("frozen pick for played" in p for p in checks.frozen_log(old, new, now=NOW))


def test_history_rewrite_and_lost_game_fail():
    old, new = log(), log()
    new["games"]["open"]["versions"] = [["2026-12-14T00:00:00+00:00", 0.9]]
    del new["games"]["played"]
    ps = checks.frozen_log(old, new, now=NOW)
    assert any("rewritten" in p for p in ps) and any("disappeared" in p for p in ps)


def test_market_and_result_changes():
    old = log()
    old["games"]["played"].update(result=3, p_market=0.58)
    new = copy.deepcopy(old)
    new["games"]["played"].update(result=-3, p_market=0.6)
    ps = checks.frozen_log(old, new, now=NOW)
    assert any("market" in p for p in ps) and any("without a logged correction" in p for p in ps)
    new["games"]["played"].update(p_market=0.58, corrections=[["2026-12-15T00:00:00+00:00", 3, -3]])
    assert checks.frozen_log(old, new, now=NOW) == []


def test_postponed_game_reopens_append_only():
    old, new = log(), log()
    new["games"]["played"].update(kickoff=FUTURE, versions=[*old["games"]["played"]["versions"], ["2026-12-14T19:30:00+00:00", 0.6]], p_home=0.6)
    assert checks.frozen_log(old, new, now=NOW) == []


def test_missing_log_after_publishing_fails():
    assert checks.frozen_log(None, log(), had_site=True, now=NOW)
    assert checks.frozen_log(None, log(), had_site=False, now=NOW) == []


def test_update_log_never_touches_a_started_game(tmp_path, monkeypatch):
    """The real update_log, run after kickoff with a different probability, leaves the pick as it was."""
    monkeypatch.setenv("FBN_DATA_DIR", str(tmp_path))
    d = pd.DataFrame([{"game_id": "g1", "season": 2026, "week": 15, "home_team": "BUF", "away_team": "MIA",
                       "gameday": "2026-12-14", "gametime": "13:00", "result": float("nan"), "p_model": 0.61, "p_market": float("nan")}])
    before = dt.datetime(2026, 12, 14, 12, 0, tzinfo=dt.UTC)
    _, first = export.update_log(d, 2026, now=before)
    export._commit()
    d.loc[0, "p_model"] = 0.75
    _, second = export.update_log(d, 2026, now=NOW, write=False)
    assert checks.frozen_log(export.read_log(), second, now=NOW) == []
    assert second["games"]["g1"]["p_home"] == 0.61
