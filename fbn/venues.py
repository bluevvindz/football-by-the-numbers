"""Where each game was played, from our own stadium table (config/stadiums.csv: the home team's stadium by
season, with coordinates and roof type) plus a short list of one-off moves (config/stadium_exceptions.csv).
Neutral-site games (London, Germany, Super Bowls...) are left out: we don't place them.

Roof type is fixed by the building: 'dome' (always covered), 'retractable' (open or closed on the day,
which we don't know, so these never count as outdoor games), 'outdoor'."""
from __future__ import annotations

import pandas as pd

from fbn.core import CONFIG_DIR


def stadiums() -> pd.DataFrame:
    return pd.read_csv(CONFIG_DIR / "stadiums.csv")


def place(g: pd.DataFrame) -> pd.DataFrame:
    """game_id -> stadium, lat, lon, kind, for every non-neutral game we can place."""
    st = stadiums()
    ex = pd.read_csv(CONFIG_DIR / "stadium_exceptions.csv").set_index("game_id")
    rows = []
    for r in g[g.location != "Neutral"][["game_id", "season", "home_team"]].itertuples():
        if r.game_id in ex.index:
            e = ex.loc[r.game_id]
            rows.append((r.game_id, e.stadium, e.lat, e.lon, e.kind))
            continue
        m = st[(st.team == r.home_team) & (st["from"] <= r.season) & (st["to"] >= r.season)]
        if len(m) == 1:
            s = m.iloc[0]
            rows.append((r.game_id, s.stadium, s.lat, s.lon, s.kind))
    return pd.DataFrame(rows, columns=["game_id", "stadium", "lat", "lon", "kind"])
