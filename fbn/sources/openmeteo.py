"""Kickoff weather from Open-Meteo's historical weather API (ERA5 reanalysis, CC BY 4.0, attribution
"Weather data by Open-Meteo.com"), at each stadium's coordinates and the scheduled kickoff hour.

This is the weather over the stadium's area at kickoff, from a ~25 km weather-model grid, not a reading
inside the stadium. Domes get no weather; retractable roofs get it but are never counted as outdoor games
because we don't know if the roof was open. The archive runs about five days behind, so the newest games
fill in on a later run. Only games without weather yet are fetched, one request per stadium.
"""
from __future__ import annotations

import datetime as dt

import pandas as pd

from fbn.core import SourceError, SourceResult, raw_dir, table_root, write_parquet
from fbn.venues import place

URL = "https://archive-api.open-meteo.com/v1/archive"
LAG_DAYS = 6


def kickoff_hour(t) -> int | None:
    if not isinstance(t, str) or ":" not in t:
        return None
    hh, mm = t.split(":")[:2]
    return min(23, int(hh) + (1 if int(mm) >= 30 else 0))


def run(cfg: dict, http, force: bool = False) -> SourceResult:
    sched = pd.read_parquet(table_root("schedules") / "data.parquet")
    from fbn.load import FRANCHISE
    for c in ("home_team", "away_team"):
        sched[c] = sched[c].replace(FRANCHISE)
    path = raw_dir("weather") / "data.parquet"
    have = pd.read_parquet(path) if path.exists() and not force else pd.DataFrame(columns=["game_id"])
    cutoff = (dt.date.today() - dt.timedelta(days=LAG_DAYS)).isoformat()
    g = sched[sched.gameday.astype(str) <= cutoff]
    pl = place(g)
    pl = pl[(pl.kind != "dome") & ~pl.game_id.isin(have.game_id)].merge(g[["game_id", "gameday", "gametime"]], on="game_id")
    pl["hour"] = pl.gametime.map(kickoff_hour)
    pl = pl[pl.hour.notna()]
    new = []
    for (lat, lon), z in pl.groupby(["lat", "lon"]):
        r = http.get(URL, params={"latitude": lat, "longitude": lon, "start_date": str(z.gameday.min()), "end_date": str(z.gameday.max()),
                                  "hourly": "temperature_2m,wind_speed_10m,precipitation", "temperature_unit": "fahrenheit",
                                  "wind_speed_unit": "mph", "precipitation_unit": "inch", "timezone": "America/New_York"}, timeout=120)
        h = r.json().get("hourly")
        if not h or "time" not in h:
            raise SourceError(f"open-meteo: no hourly data for {lat},{lon}")
        hw = pd.DataFrame(h).set_index("time")
        for x in z.itertuples():
            k = f"{x.gameday}T{int(x.hour):02d}:00"
            if k in hw.index and pd.notna(hw.at[k, "temperature_2m"]):
                new.append({"game_id": x.game_id, "temp_f": round(float(hw.at[k, "temperature_2m"]), 1),
                            "wind_mph": round(float(hw.at[k, "wind_speed_10m"]), 1), "precip_in": round(float(hw.at[k, "precipitation"] or 0), 2)})
    out = pd.concat([have, pd.DataFrame(new)], ignore_index=True) if len(have) else pd.DataFrame(new)
    if len(out):
        write_parquet(out.drop_duplicates("game_id", keep="last"), path)
    return SourceResult(rows=len(new), detail={"new_games": len(new), "locations": int(pl[["lat", "lon"]].drop_duplicates().shape[0])},
                        last_data_date=str(pl.gameday.max()) if len(pl) else None)
