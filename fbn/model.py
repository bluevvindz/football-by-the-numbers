"""The game model: an Elo rating plus a season-to-date efficiency rating, blended by a logistic
regression that is refit each season on earlier seasons only (walk-forward, so every backtest
probability was made without knowing that season's results).

Pieces:
* elo():        538-style Elo (K=20, 48-point home edge, margin-of-victory multiplier, a third of the
                way back to average each off-season). Ratings before every game are kept.
* epa_rating(): each team's recent net EPA per play (offense minus defense), decaying 8% a game,
                shrunk toward zero early in a season and carried 40% into the next.
* blend():      logistic regression on Elo difference (as log-odds), EPA difference and rest difference.
* simulate():   plays out the rest of the regular season 10,000 times with the blend's probabilities.
"""
from __future__ import annotations

import math

import numpy as np
import pandas as pd

K, HFA, REVERT, BASE = 20.0, 48.0, 1 / 3, 1505.0
FIRST_TRAIN, FIRST_TEST = 2001, 2006
FEATURES = ["logit_elo", "epa_diff", "rest_diff"]


def elo(g: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, float], list[dict]]:
    """Pre-game Elo for every game (played or not). Returns (per-game frame, current ratings, history)."""
    r: dict[str, float] = {}
    rows, hist, cur = [], [], None
    for x in g.itertuples():
        if x.season != cur:
            cur = x.season
            for t in r:
                r[t] = BASE * REVERT + r[t] * (1 - REVERT)
        h, a = x.home_team, x.away_team
        r.setdefault(h, BASE)
        r.setdefault(a, BASE)
        hfa = 0.0 if x.location == "Neutral" else HFA
        dr = r[h] + hfa - r[a]
        p = 1 / (1 + 10 ** (-dr / 400))
        rows.append((x.Index, r[h], r[a], p))
        if pd.isna(x.result):
            continue
        res = 1.0 if x.result > 0 else 0.0 if x.result < 0 else 0.5
        mult = 1.0 if x.result == 0 else math.log(abs(x.result) + 1) * 2.2 / ((dr if res == 1 else -dr) * 0.001 + 2.2)
        d = K * mult * (res - p)
        r[h] += d
        r[a] -= d
        hist.append({"season": int(x.season), "week": int(x.week), "game_id": x.game_id, h: round(r[h], 1), a: round(r[a], 1)})
    out = pd.DataFrame(rows, columns=["i", "elo_home", "elo_away", "p_elo"]).set_index("i")
    return out, r, hist


def team_game_epa(con) -> pd.DataFrame:
    """Net EPA per play for each team in each game (all game types)."""
    return con.sql("""
        with s as (select * from pbp where play_type in ('pass','run') and coalesce(qb_kneel,0)=0 and coalesce(qb_spike,0)=0
                   and epa is not null),
        o as (select game_id, posteam team, avg(epa) off from s group by all),
        d as (select game_id, defteam team, avg(epa) def from s group by all)
        select o.game_id, o.team, o.off, d.def, o.off - d.def net from o join d using (game_id, team)""").df()


def epa_rating(g: pd.DataFrame, tge: pd.DataFrame) -> pd.DataFrame:
    """Each team's pre-game EPA rating for every game in g (played or not), plus the current rating."""
    net = {(r.game_id, r.team): r.net for r in tge.itertuples()}
    state: dict[str, list] = {}   # team -> [sum, weight, season]
    pre = []
    for x in g.itertuples():
        vals = []
        for t in (x.home_team, x.away_team):
            s = state.setdefault(t, [0.0, 0.0, x.season])
            if s[2] != x.season:
                s[0] *= 0.4
                s[1] *= 0.4
                s[2] = x.season
            vals.append(s[0] / (s[1] + 2))   # two pseudo-games at league average
        pre.append((x.Index, vals[0], vals[1]))
        if pd.isna(x.result):
            continue
        for t in (x.home_team, x.away_team):
            v = net.get((x.game_id, t))
            if v is None:
                continue
            s = state[t]
            s[0] = s[0] * 0.92 + v
            s[1] = s[1] * 0.92 + 1
    out = pd.DataFrame(pre, columns=["i", "epa_home", "epa_away"]).set_index("i")
    out.attrs["current"] = {t: s[0] / (s[1] + 2) for t, s in state.items()}
    out.attrs["current_season"] = {t: s[2] for t, s in state.items()}
    return out


def fit_logit(X: np.ndarray, y: np.ndarray, l2: float = 0.1, iters: int = 50) -> np.ndarray:
    """Logistic regression by Newton's method with a small ridge penalty. Returns [intercept, coefs...]."""
    X1 = np.column_stack([np.ones(len(X)), X])
    w = np.zeros(X1.shape[1])
    pen = np.eye(len(w)) * l2
    pen[0, 0] = 0
    for _ in range(iters):
        p = 1 / (1 + np.exp(-X1 @ w))
        grad = X1.T @ (p - y) + pen @ w
        H = (X1 * (p * (1 - p))[:, None]).T @ X1 + pen
        step = np.linalg.solve(H, grad)
        w -= step
        if np.abs(step).max() < 1e-8:
            break
    return w


def predict(w: np.ndarray, X: np.ndarray) -> np.ndarray:
    return 1 / (1 + np.exp(-(w[0] + X @ w[1:])))


def market_prob(g: pd.DataFrame) -> pd.Series:
    """Closing moneyline win probability for the home team, bookmaker margin removed."""
    def imp(ml):
        return np.where(ml < 0, -ml / (-ml + 100), 100 / (ml + 100))
    ok = g.home_moneyline.notna() & g.away_moneyline.notna() & (g.home_moneyline != 0) & (g.away_moneyline != 0)
    ph, pa = imp(g.home_moneyline.fillna(100).astype(float)), imp(g.away_moneyline.fillna(100).astype(float))
    return pd.Series(np.where(ok, ph / (ph + pa), np.nan), index=g.index)


def blend(g: pd.DataFrame, tge: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    e, ratings, hist = elo(g)
    r = epa_rating(g, tge)
    d = g.join(e).join(r)
    d["logit_elo"] = np.log(d.p_elo / (1 - d.p_elo))
    d["epa_diff"] = d.epa_home - d.epa_away
    d["rest_diff"] = (d.home_rest.fillna(7) - d.away_rest.fillna(7)).clip(-7, 7)
    d["y"] = np.where(d.result > 0, 1.0, np.where(d.result < 0, 0.0, np.nan))
    d["p_model"] = np.nan
    seasons = sorted(d.season.unique())
    w = None
    for S in seasons:
        if S < FIRST_TEST:
            continue
        tr = d[(d.season < S) & (d.season >= FIRST_TRAIN) & d.y.notna()]
        w = fit_logit(tr[FEATURES].to_numpy(), tr.y.to_numpy())
        idx = d.index[d.season == S]
        d.loc[idx, "p_model"] = predict(w, d.loc[idx, FEATURES].to_numpy())
    d["p_market"] = market_prob(d)
    model = {"coef": {"intercept": float(w[0]), **{f: float(c) for f, c in zip(FEATURES, w[1:])}},
             "elo": {t: round(v, 1) for t, v in ratings.items()}, "epa": {t: round(v, 4) for t, v in r.attrs["current"].items()},
             "hfa_elo": HFA, "history": hist}
    return d, model


def prob(model: dict, home: str, away: str, neutral: bool = False, rest_diff: float = 0.0) -> float:
    """The same formula the site's team picker runs in the browser."""
    dr = model["elo"][home] + (0 if neutral else HFA) - model["elo"][away]
    pe = 1 / (1 + 10 ** (-dr / 400))
    c = model["coef"]
    z = c["intercept"] + c["logit_elo"] * math.log(pe / (1 - pe)) + c["epa_diff"] * (model["epa"][home] - model["epa"][away]) \
        + c["rest_diff"] * rest_diff
    if neutral:   # the fitted intercept is mostly home edge; a neutral site gets none of it
        z -= c["intercept"]
    return 1 / (1 + math.exp(-z))


# ------------------------------------------------------------------ scoring

def score(df: pd.DataFrame, col: str) -> dict:
    y, p = df.y.to_numpy(), df[col].clip(1e-4, 1 - 1e-4).to_numpy()
    return {"games": int(len(df)), "right": int(((p > 0.5) == (y == 1)).sum()), "accuracy": round(float(((p > 0.5) == (y == 1)).mean()), 4),
            "brier": round(float(((p - y) ** 2).mean()), 4)}


def scorecard(d: pd.DataFrame, eras: list[dict], current: int) -> dict:
    t = d[d.y.notna() & d.p_model.notna() & d.p_market.notna()].copy()
    by_season = []
    for S, x in t.groupby("season"):
        by_season.append({"season": int(S), "model": score(x, "p_model"), "market": score(x, "p_market")})
    by_era = []
    for e in eras:
        x = t[(t.season >= e["from"]) & (t.season <= e["to"])]
        if len(x):
            by_era.append({"era": e["name"], "from": e["from"], "to": e["to"], "model": score(x, "p_model"), "market": score(x, "p_market")})
    cal = []
    t["bin"] = (t.p_model * 10).astype(int).clip(0, 9)
    for b, x in t.groupby("bin"):
        cal.append({"bin": int(b), "games": int(len(x)), "predicted": round(float(x.p_model.mean()), 4), "actual": round(float(x.y.mean()), 4)})
    cal_m = []
    t["binm"] = (t.p_market * 10).astype(int).clip(0, 9)
    for b, x in t.groupby("binm"):
        cal_m.append({"bin": int(b), "games": int(len(x)), "predicted": round(float(x.p_market.mean()), 4), "actual": round(float(x.y.mean()), 4)})
    dis = t[(t.p_model > 0.5) != (t.p_market > 0.5)]
    return {"from": int(t.season.min()), "to": int(t.season.max()), "overall": {"model": score(t, "p_model"), "market": score(t, "p_market")},
            "by_season": by_season, "by_era": by_era, "calibration": cal, "calibration_market": cal_m,
            "disagree": {"games": int(len(dis)), "model_right": int(((dis.p_model > 0.5) == (dis.y == 1)).sum())},
            "playoffs": {"model": score(t[t.game_type != "REG"], "p_model"), "market": score(t[t.game_type != "REG"], "p_market")},
            "this_season": {"model": score(t[t.season == current], "p_model"), "market": score(t[t.season == current], "p_market")}
            if (t.season == current).any() else None}


def season_wins_backtest(d: pd.DataFrame, first: int, last: int, week: int = 9) -> dict:
    """Expected final wins from Week `week`, with Elo frozen then, vs 'keep the current pace'."""
    errs_m, errs_p = [], []
    for S in range(first, last + 1):
        x = d[(d.season == S) & (d.game_type == "REG")]
        if x.result.isna().any() or not len(x):
            continue
        past, fut = x[x.week < week], x[x.week >= week]
        rating = {}
        for r in past.itertuples():
            rating[r.home_team], rating[r.away_team] = r.elo_home, r.elo_away
        for r in fut.itertuples():   # teams on a bye before `week` keep their first rating
            rating.setdefault(r.home_team, r.elo_home)
            rating.setdefault(r.away_team, r.elo_away)
        wins = {}
        for r in x.itertuples():
            res = 1.0 if r.result > 0 else 0.0 if r.result < 0 else 0.5
            for t, v in ((r.home_team, res), (r.away_team, 1 - res)):
                wins[t] = wins.get(t, 0.0) + v
        pw, gp, exp = {}, {}, {}
        for r in past.itertuples():
            res = 1.0 if r.result > 0 else 0.0 if r.result < 0 else 0.5
            for t, v in ((r.home_team, res), (r.away_team, 1 - res)):
                pw[t] = pw.get(t, 0.0) + v
                gp[t] = gp.get(t, 0) + 1
        for t in wins:
            exp[t] = pw.get(t, 0.0)
        for r in fut.itertuples():
            hfa = 0 if r.location == "Neutral" else HFA
            p = 1 / (1 + 10 ** (-(rating[r.home_team] + hfa - rating[r.away_team]) / 400))
            exp[r.home_team] += p
            exp[r.away_team] += 1 - p
        total = {t: gp.get(t, 0) + ((fut.home_team == t) | (fut.away_team == t)).sum() for t in wins}
        for t in wins:
            errs_m.append(abs(exp[t] - wins[t]))
            pace = pw.get(t, 0.0) / gp[t] * total[t] if gp.get(t) else total[t] / 2
            errs_p.append(abs(pace - wins[t]))
    return {"from": first, "to": last, "week": week, "team_seasons": len(errs_m),
            "model_miss": round(float(np.mean(errs_m)), 2), "pace_miss": round(float(np.mean(errs_p)), 2)}


# --------------------------------------------------------------- simulation

def simulate(d: pd.DataFrame, teams: pd.DataFrame, season: int, n: int = 10_000, seed: int = 1) -> dict | None:
    """Play out the rest of the regular season n times. Simplified tiebreakers (disclosed on the page):
    ties in the standings go to the better division record (for division titles) or conference record
    (for wild cards), then a coin flip. The NFL's full list (head-to-head, common games, strength of
    victory...) is longer."""
    x = d[(d.season == season) & (d.game_type == "REG")]
    fut = x[x.result.isna()]
    if not len(x) or not len(fut):
        return None
    T = list(teams.team)
    ix = {t: i for i, t in enumerate(T)}
    div = teams.set_index("team").division.to_dict()
    conf = teams.set_index("team").conf.to_dict()
    nT = len(T)
    wins = np.zeros(nT)
    dwin, cwin = np.zeros(nT), np.zeros(nT)
    for r in x[x.result.notna()].itertuples():
        res = 1.0 if r.result > 0 else 0.0 if r.result < 0 else 0.5
        h, a = ix[r.home_team], ix[r.away_team]
        wins[h] += res
        wins[a] += 1 - res
        if div[r.home_team] == div[r.away_team]:
            dwin[h] += res
            dwin[a] += 1 - res
        if conf[r.home_team] == conf[r.away_team]:
            cwin[h] += res
            cwin[a] += 1 - res
    rng = np.random.default_rng(seed)
    p = fut.p_model.to_numpy()
    out = (rng.random((n, len(fut))) < p).astype(float)   # 1 = home wins (ties are too rare to model)
    W = np.tile(wins, (n, 1))
    DW, CW = np.tile(dwin, (n, 1)), np.tile(cwin, (n, 1))
    for j, r in enumerate(fut.itertuples()):
        h, a = ix[r.home_team], ix[r.away_team]
        W[:, h] += out[:, j]
        W[:, a] += 1 - out[:, j]
        if div[r.home_team] == div[r.away_team]:
            DW[:, h] += out[:, j]
            DW[:, a] += 1 - out[:, j]
        if conf[r.home_team] == conf[r.away_team]:
            CW[:, h] += out[:, j]
            CW[:, a] += 1 - out[:, j]
    noise = rng.random((n, nT)) * 1e-6
    div_key = W + DW * 1e-3 + noise
    wc_key = W + CW * 1e-3 + noise
    made, won_div, top = np.zeros(nT), np.zeros(nT), np.zeros(nT)
    for c in ("AFC", "NFC"):
        cidx = [ix[t] for t in T if conf[t] == c]
        winners = []
        for dv in sorted({div[t] for t in T if conf[t] == c}):
            didx = np.array([ix[t] for t in T if div[t] == dv])
            winners.append(didx[np.argmax(div_key[:, didx], axis=1)])
        winners = np.stack(winners, axis=1)   # n x 4
        for k in range(winners.shape[1]):
            np.add.at(won_div, winners[:, k], 1)
            np.add.at(made, winners[:, k], 1)
        # seed 1 = best division winner
        wk = np.take_along_axis(wc_key, winners, axis=1)
        np.add.at(top, winners[np.arange(n), np.argmax(wk, axis=1)], 1)
        # wild cards: best 3 of the rest
        cidx = np.array(cidx)
        key = wc_key[:, cidx].copy()
        for k in range(winners.shape[1]):
            key[cidx[None, :] == winners[:, [k]]] = -1
        order = np.argsort(-key, axis=1)[:, :3]
        for k in range(3):
            np.add.at(made, cidx[order[:, k]], 1)
    res = {}
    for t in T:
        i = ix[t]
        res[t] = {"wins_now": float(wins[i]), "mean_wins": round(float(W[:, i].mean()), 2),
                  "wins_p10": float(np.percentile(W[:, i], 10)), "wins_p90": float(np.percentile(W[:, i], 90)),
                  "playoffs": round(made[i] / n, 4), "division": round(won_div[i] / n, 4), "top_seed": round(top[i] / n, 4)}
    return {"sims": n, "games_left": int(len(fut)), "teams": res}
