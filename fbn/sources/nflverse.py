"""nflverse data releases (github.com/nflverse/nflverse-data), CC BY 4.0: play-by-play, schedules
(scores, rest, betting lines), player IDs and positions, team colors and logo links, and game officials
(extracted from the NFL's official game reports).

Not used, on purpose: the schedule file's referee, roof, surface, temperature and wind columns (their
upstream source isn't documented and may be Pro Football Reference, whose terms forbid this use), its
Pro Football Reference ids, and contracts (OverTheCap; reuse terms not confirmed). Downloaded from GitHub release assets, no key.

Play-by-play is one file per season. Past seasons are fetched once (when missing from the store, or
on a forced run); the current and previous season are fetched every run, because nflverse rebuilds
them nightly during the season and corrects late stat changes.
"""
from __future__ import annotations

import io

import pandas as pd

from fbn.core import SourceError, SourceResult, raw_dir, write_parquet

BASE = "https://github.com/nflverse/nflverse-data/releases/download"
FIRST_SEASON = 1999
PBP_COLS = ["play_id", "game_id", "season", "season_type", "week", "game_date", "home_team", "away_team", "posteam",
            "defteam", "play_type", "down", "ydstogo", "yardline_100", "qtr", "time", "wp", "wpa", "epa", "success",
            "pass", "rush", "qb_dropback", "qb_epa", "qb_kneel", "qb_spike", "qb_scramble", "passer_player_id",
            "passer_player_name", "rusher_player_id", "rusher_player_name", "receiver_player_id",
            "receiver_player_name", "interception", "fumble", "fumble_lost", "third_down_converted",
            "third_down_failed", "fourth_down_converted", "field_goal_attempt", "field_goal_result", "kick_distance",
            "kickoff_attempt", "touchback", "two_point_attempt", "penalty", "penalty_team", "penalty_type",
            "total_home_score", "total_away_score", "home_wp", "game_seconds_remaining", "quarter_seconds_remaining", "desc",
            "posteam_score", "defteam_score", "posteam_timeouts_remaining", "defteam_timeouts_remaining", "fg_prob",
            "drive", "yards_gained", "kicker_player_name", "kicker_player_id", "drive_start_yard_line"]
SMALL = {
    "schedules": (f"{BASE}/schedules/games.csv", "csv",
                  {"game_id", "season", "game_type", "week", "gameday", "gametime", "home_team", "away_team",
                   "home_score", "away_score", "result", "location", "home_rest", "away_rest", "home_moneyline",
                   "away_moneyline", "spread_line", "total", "total_line", "weekday", "div_game"}, 7_000),
    "officials": (f"{BASE}/officials/officials.csv", "csv",
                  {"game_id", "official_name", "official_id", "position", "season"}, 40_000),
    "teams": (f"{BASE}/teams/teams_colors_logos.csv", "csv",
              {"team_abbr", "team_name", "team_nick", "team_color", "team_color2", "team_logo_espn"}, 32),
    "players": (f"{BASE}/players/players.parquet", "parquet",
                {"gsis_id", "display_name", "position", "birth_date"}, 20_000),
}


def _read(content: bytes, kind: str) -> pd.DataFrame:
    if kind == "csv":
        return pd.read_csv(io.BytesIO(content), low_memory=False)
    return pd.read_parquet(io.BytesIO(content))


def current_season(sched: pd.DataFrame) -> int:
    return int(sched["season"].max())


def run(cfg: dict, http, force: bool = False) -> SourceResult:
    detail: dict = {}
    rows = 0
    for table, (url, kind, need, min_rows) in SMALL.items():
        df = _read(http.get(url, timeout=300).content, kind)
        missing = need - set(df.columns)
        if missing:
            raise SourceError(f"{table}: nflverse layout changed, missing columns {sorted(missing)}")
        if len(df) < min_rows:
            raise SourceError(f"{table}: only {len(df)} rows (expected at least {min_rows})")
        df = df[sorted(need)]   # keep only the columns we use (drops e.g. Pro Football Reference ids)
        write_parquet(df, raw_dir(table) / "data.parquet")
        detail[table] = len(df)
        rows += len(df)
    sched = pd.read_parquet(raw_dir("schedules") / "data.parquet")
    cur = current_season(sched)
    fetched = []
    for season in range(FIRST_SEASON, cur + 1):
        path = raw_dir("pbp") / f"season={season}.parquet"
        if path.exists() and season < cur - 1 and not force:
            continue
        r = http.get(f"{BASE}/pbp/play_by_play_{season}.parquet", timeout=300, ok_statuses=(200, 404))
        if r.status_code == 404:
            if season == cur:   # before Week 1 the new season's file may not exist yet
                continue
            raise SourceError(f"play-by-play for {season} is missing from nflverse")
        df = _read(r.content, "parquet")
        missing = set(PBP_COLS) - set(df.columns)
        if missing:
            raise SourceError(f"pbp {season}: missing columns {sorted(missing)}")
        df = df[PBP_COLS]
        if season < cur and len(df) < 40_000:
            raise SourceError(f"pbp {season}: only {len(df)} plays")
        write_parquet(df, path)
        fetched.append(season)
        rows += len(df)
    detail["pbp_fetched"] = fetched
    # FTN charting (play action, screens, RPO, motion, blitzers), 2022 on, CC BY-SA 4.0: credit FTN Data via nflverse
    for season in range(2022, cur + 1):
        path = raw_dir("ftn") / f"season={season}.parquet"
        if path.exists() and season < cur - 1 and not force:
            continue
        r = http.get(f"{BASE}/ftn_charting/ftn_charting_{season}.parquet", timeout=300, ok_statuses=(200, 404))
        if r.status_code == 404:
            if season == cur:
                continue
            raise SourceError(f"FTN charting for {season} is missing from nflverse")
        df = _read(r.content, "parquet")
        need = {"nflverse_game_id", "nflverse_play_id", "is_play_action", "is_screen_pass", "is_rpo", "is_motion", "n_blitzers"}
        if need - set(df.columns):
            raise SourceError(f"ftn {season}: missing columns {sorted(need - set(df.columns))}")
        df = df[sorted(need)]
        if df.duplicated(["nflverse_game_id", "nflverse_play_id"]).any():
            raise SourceError(f"ftn {season}: repeated play ids")
        write_parquet(df, path)
        rows += len(df)
    detail["season"] = cur
    played = sched[(sched.season == cur) & sched.result.notna()]
    last = str(played.gameday.max()) if len(played) else None
    return SourceResult(rows=rows, detail=detail, last_data_date=last)
