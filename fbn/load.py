"""Read the raw store: DuckDB views over the play-by-play files, pandas frames for the small tables."""
from __future__ import annotations

import duckdb
import pandas as pd

from fbn.core import CONFIG_DIR, table_root

# Relocated franchises: schedules use the city code of the time, play-by-play already uses today's.
FRANCHISE = {"OAK": "LV", "SD": "LAC", "STL": "LA"}


def teams() -> pd.DataFrame:
    return pd.read_csv(CONFIG_DIR / "teams.csv")


def schedules() -> pd.DataFrame:
    g = pd.read_parquet(table_root("schedules") / "data.parquet")
    for c in ("home_team", "away_team"):
        g[c] = g[c].replace(FRANCHISE)
    g = g.sort_values(["season", "week", "gameday", "gametime", "game_id"]).reset_index(drop=True)
    return g


def small(name: str) -> pd.DataFrame:
    return pd.read_parquet(table_root(name) / "data.parquet")


def connect() -> duckdb.DuckDBPyConnection:
    c = duckdb.connect()
    pbp = (table_root("pbp") / "season=*.parquet").as_posix()
    c.sql(f"create view pbp as select * from read_parquet('{pbp}', union_by_name=true)")
    # regular-season scrimmage plays (no kneels or spikes): the base for team and player efficiency
    c.sql("""create view plays as select * from pbp where season_type='REG' and play_type in ('pass','run')
             and coalesce(qb_kneel,0)=0 and coalesce(qb_spike,0)=0""")
    ftn = table_root("ftn")
    if list(ftn.glob("season=*.parquet")):
        c.sql(f"create view ftn as select * from read_parquet('{(ftn / 'season=*.parquet').as_posix()}', union_by_name=true)")
    return c
