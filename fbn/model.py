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
FEATURES = ["home", "logit_elo", "epa_diff", "rest_diff"]   # "home" = 1 unless the game is at a neutral site; no free intercept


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
        if pd.isna(x.result):
            rows.append((x.Index, r[h], r[a], p, np.nan, np.nan))
            continue
        res = 1.0 if x.result > 0 else 0.0 if x.result < 0 else 0.5
        mult = 1.0 if x.result == 0 else math.log(abs(x.result) + 1) * 2.2 / ((dr if res == 1 else -dr) * 0.001 + 2.2)
        d = K * mult * (res - p)
        rows.append((x.Index, r[h], r[a], p, r[h] + d, r[a] - d))
        r[h] += d
        r[a] -= d
        hist.append({"season": int(x.season), "week": int(x.week), "game_id": x.game_id, h: round(r[h], 1), a: round(r[a], 1)})
    out = pd.DataFrame(rows, columns=["i", "elo_home", "elo_away", "p_elo", "elo_home_post", "elo_away_post"]).set_index("i")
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


def fit_logit(X: np.ndarray, y: np.ndarray, l2: float = 0.1, iters: int = 50, intercept: bool = True) -> np.ndarray:
    """Logistic regression by Newton's method with a small ridge penalty. Returns [intercept, coefs...]
    (intercept 0 when intercept=False)."""
    X1 = np.column_stack([np.ones(len(X)), X])
    w = np.zeros(X1.shape[1])
    pen = np.eye(len(w)) * l2
    pen[0, 0] = 0 if intercept else 1e12   # a huge penalty pins the intercept at 0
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
    d["home"] = (d.location != "Neutral").astype(float)
    d["rest_diff"] = (d.home_rest.fillna(7) - d.away_rest.fillna(7)).clip(-7, 7)
    d["y"] = np.where(d.result > 0, 1.0, np.where(d.result < 0, 0.0, np.nan))
    d["p_model"] = np.nan
    seasons = sorted(d.season.unique())
    w = None
    for S in seasons:
        if S < FIRST_TEST:
            continue
        tr = d[(d.season < S) & (d.season >= FIRST_TRAIN) & d.y.notna()]
        w = fit_logit(tr[FEATURES].to_numpy(), tr.y.to_numpy(), intercept=False)
        idx = d.index[d.season == S]
        d.loc[idx, "p_model"] = predict(w, d.loc[idx, FEATURES].to_numpy())
    d["p_market"] = market_prob(d)
    model = {"coef": {f: float(c) for f, c in zip(FEATURES, w[1:])},
             "elo": {t: round(v, 1) for t, v in ratings.items()}, "epa": {t: round(v, 4) for t, v in r.attrs["current"].items()},
             "hfa_elo": HFA, "history": hist}
    return d, model


def prob(model: dict, home: str, away: str, neutral: bool = False, rest_diff: float = 0.0) -> float:
    """The same formula the site's team picker runs in the browser."""
    dr = model["elo"][home] + (0 if neutral else HFA) - model["elo"][away]
    pe = 1 / (1 + 10 ** (-dr / 400))
    c = model["coef"]
    z = c["home"] * (0 if neutral else 1) + c["logit_elo"] * math.log(pe / (1 - pe)) \
        + c["epa_diff"] * (model["epa"][home] - model["epa"][away]) + c["rest_diff"] * rest_diff
    return 1 / (1 + math.exp(-z))


# ------------------------------------------------------------------ scoring

def score(df: pd.DataFrame, col: str) -> dict:
    """Brier on every game; 'right' only on games where this forecaster had a favorite (exact 50/50 has none)."""
    y, p = df.y.to_numpy(), df[col].clip(1e-4, 1 - 1e-4).to_numpy()
    fav = np.abs(p - 0.5) > 1e-9
    right = ((p > 0.5) == (y == 1)) & fav
    return {"games": int(len(df)), "picked": int(fav.sum()), "right": int(right.sum()),
            "accuracy": round(float(right.sum() / max(1, fav.sum())), 4), "brier": round(float(((p - y) ** 2).mean()), 4)}


def both(x: pd.DataFrame) -> dict:
    """Model vs market on the same games: winner-picking on games where the market had a favorite, Brier on all.
    Without market odds, the model alone."""
    f = x[~x._pk]
    out = {}
    cols = (("model", "p_model"), ("market", "p_market")) if x.p_market.notna().all() and len(x) else (("model", "p_model"),)
    for name, col in cols:
        r = score(f, col)
        r["brier"], r["brier_games"] = score(x, col)["brier"], int(len(x))
        out[name] = r
    return out


def scorecard(d: pd.DataFrame, eras: list[dict], current: int) -> dict:
    has_m = bool(d.p_market.notna().any())
    t = d[d.y.notna() & d.p_model.notna() & (d.p_market.notna() if has_m else True)].copy()
    # games where the market had no favorite (identical moneylines) count for Brier, not for winner-picking
    t = t.assign(_pk=(t.p_market - 0.5).abs() < 1e-9) if has_m else t.assign(_pk=False)
    t_fav = t[~t._pk]
    by_season = []
    for S, x in t.groupby("season"):
        by_season.append({"season": int(S), **both(x)})
    by_era = []
    for e in eras:
        x = t[(t.season >= e["from"]) & (t.season <= e["to"])]
        if len(x):
            by_era.append({"era": e["name"], "from": e["from"], "to": e["to"], **both(x)})
    cal = []
    t["bin"] = (t.p_model * 10).astype(int).clip(0, 9)
    for b, x in t.groupby("bin"):
        cal.append({"bin": int(b), "games": int(len(x)), "predicted": round(float(x.p_model.mean()), 4), "actual": round(float(x.y.mean()), 4)})
    cal_m = []
    if has_m:
        t["binm"] = (t.p_market * 10).astype(int).clip(0, 9)
        for b, x in t.groupby("binm"):
            cal_m.append({"bin": int(b), "games": int(len(x)), "predicted": round(float(x.p_market.mean()), 4), "actual": round(float(x.y.mean()), 4)})
    dis = t_fav[(t_fav.p_model > 0.5) != (t_fav.p_market > 0.5)] if has_m else t_fav.iloc[:0]
    return {"from": int(t.season.min()), "to": int(t.season.max()), "overall": both(t),
            "pickem_games": int(t._pk.sum()),
            "by_season": by_season, "by_era": by_era, "calibration": cal, "calibration_market": cal_m,
            "market": has_m,
            "disagree": {"games": int(len(dis)), "model_right": int(((dis.p_model > 0.5) == (dis.y == 1)).sum())} if has_m else None,
            "playoffs": both(t[t.game_type != "REG"]),
            "this_season": both(t[t.season == current])
            if (t.season == current).any() else None}


def season_wins_backtest(d: pd.DataFrame, first: int, last: int, week: int = 9) -> dict:
    """Expected final wins from Week `week`: wins so far plus Elo win chances for the rest, with Elo frozen
    AFTER every game before `week`. Compared with two simple rivals: keep the current pace, and the current
    pace pulled halfway to .500. A retrospective test: Elo's settings were chosen with hindsight."""
    errs = {"model": [], "pace": [], "half": []}
    seasons_won = 0
    seasons = 0
    for S in range(first, last + 1):
        x = d[(d.season == S) & (d.game_type == "REG")]
        if x.result.isna().any() or not len(x):
            continue
        past, fut = x[x.week < week], x[x.week >= week]
        rating = {}
        for r in past.itertuples():   # rating after each team's latest game before `week`
            rating[r.home_team], rating[r.away_team] = r.elo_home_post, r.elo_away_post
        for r in fut.itertuples():    # a team that hasn't played yet keeps its opening rating
            rating.setdefault(r.home_team, r.elo_home)
            rating.setdefault(r.away_team, r.elo_away)
        wins, pw, gp = {}, {}, {}
        for r in x.itertuples():
            res = 1.0 if r.result > 0 else 0.0 if r.result < 0 else 0.5
            for t, v in ((r.home_team, res), (r.away_team, 1 - res)):
                wins[t] = wins.get(t, 0.0) + v
        for r in past.itertuples():
            res = 1.0 if r.result > 0 else 0.0 if r.result < 0 else 0.5
            for t, v in ((r.home_team, res), (r.away_team, 1 - res)):
                pw[t] = pw.get(t, 0.0) + v
                gp[t] = gp.get(t, 0) + 1
        exp = {t: pw.get(t, 0.0) for t in wins}
        left = {t: 0 for t in wins}
        for r in fut.itertuples():
            hfa = 0 if r.location == "Neutral" else HFA
            p = 1 / (1 + 10 ** (-(rating[r.home_team] + hfa - rating[r.away_team]) / 400))
            exp[r.home_team] += p
            exp[r.away_team] += 1 - p
            left[r.home_team] += 1
            left[r.away_team] += 1
        se = {"model": [], "half": []}
        for t in wins:
            rate = pw[t] / gp[t] if gp.get(t) else 0.5
            e_m, e_p, e_h = abs(exp[t] - wins[t]), abs(pw.get(t, 0.0) + rate * left[t] - wins[t]), abs(pw.get(t, 0.0) + (rate + 0.5) / 2 * left[t] - wins[t])
            errs["model"].append(e_m)
            errs["pace"].append(e_p)
            errs["half"].append(e_h)
            se["model"].append(e_m)
            se["half"].append(e_h)
        seasons += 1
        seasons_won += np.mean(se["model"]) < np.mean(se["half"])
    return {"from": first, "to": last, "week": week, "team_seasons": len(errs["model"]),
            "model_miss": round(float(np.mean(errs["model"])), 2), "pace_miss": round(float(np.mean(errs["pace"])), 2),
            "half_miss": round(float(np.mean(errs["half"])), 2), "seasons": seasons, "seasons_model_beats_half": int(seasons_won)}


# --------------------------------------------------------------- simulation

def _rank(group, W, DW, CW, H, rng, same_div):
    """Order tied teams (same win total) by the NFL's main steps: head-to-head among them, division record
    (division ties), conference record, then a coin flip. Common games and strength of victory are skipped.
    A 3+ team wild-card tie uses head-to-head only when one team beat every other one (a sweep)."""
    if len(group) == 1:
        return list(group)
    order = []
    rest = list(group)
    while rest:
        if len(rest) == 1:
            order.append(rest[0])
            break
        def h2h(t):
            w = g_ = 0.0
            for o in rest:
                if o != t:
                    w += H[t][o]
                    g_ += H[t][o] + H[o][t]
            return w / g_ if g_ else 0.5
        if same_div or len(rest) == 2:
            keys = [(h2h(t), DW[t] if same_div else CW[t], CW[t], rng.random()) for t in rest]
        else:   # wild-card tie of three or more: head-to-head only if one team swept the others
            sweep = [t for t in rest if all(H[t][o] > 0 and H[o][t] == 0 for o in rest if o != t)]
            keys = [((1.0 if t in sweep else 0.0), CW[t], 0.0, rng.random()) for t in rest]
        best = max(range(len(rest)), key=lambda i: keys[i])
        order.append(rest.pop(best))   # the winner is out; the rest restart from the first step
    return order


def simulate(d: pd.DataFrame, teams: pd.DataFrame, season: int, n: int = 10_000, seed: int = 1, locked: dict | None = None) -> dict | None:
    """Play out the rest of the regular season n times. Tiebreakers follow the NFL's first steps
    (head-to-head, division record, conference record), then a coin flip; common games and strength of
    victory are skipped (disclosed on the page). `locked` maps game_id -> 1 (home wins) / 0 for tests."""
    x = d[(d.season == season) & (d.game_type == "REG")]
    fut = x[x.result.isna()]
    if not len(x) or not len(fut):
        return None
    T = list(teams.team)
    ix = {t: i for i, t in enumerate(T)}
    div = teams.set_index("team").division.to_dict()
    conf = teams.set_index("team").conf.to_dict()
    nT = len(T)
    W0, DW0, CW0 = [0.0] * nT, [0.0] * nT, [0.0] * nT
    H0 = [[0.0] * nT for _ in range(nT)]

    def add(W, DW, CW, H, h, a, res):
        W[h] += res
        W[a] += 1 - res
        H[h][a] += res
        H[a][h] += 1 - res
        if div[T[h]] == div[T[a]]:
            DW[h] += res
            DW[a] += 1 - res
        if conf[T[h]] == conf[T[a]]:
            CW[h] += res
            CW[a] += 1 - res
    for r in x[x.result.notna()].itertuples():
        add(W0, DW0, CW0, H0, ix[r.home_team], ix[r.away_team], 1.0 if r.result > 0 else 0.0 if r.result < 0 else 0.5)
    rng = np.random.default_rng(seed)
    import random as _random
    tie_rng = _random.Random(seed)
    p = fut.p_model.to_numpy()
    out = (rng.random((n, len(fut))) < p).astype(float)   # 1 = home wins (ties are too rare to model)
    if locked:
        for j, gid in enumerate(fut.game_id):
            if gid in locked:
                out[:, j] = float(locked[gid])
    fh = [ix[t] for t in fut.home_team]
    fa = [ix[t] for t in fut.away_team]
    divs = {}
    for t in T:
        divs.setdefault((conf[t], div[t]), []).append(ix[t])
    made, won_div, top = np.zeros(nT), np.zeros(nT), np.zeros(nT)
    Wall = np.zeros((n, nT))
    for k in range(n):
        W, DW, CW = W0[:], DW0[:], CW0[:]
        H = [row[:] for row in H0]
        o = out[k]
        for j in range(len(fh)):
            add(W, DW, CW, H, fh[j], fa[j], o[j])
        Wall[k] = W

        def ordered(group, same_div, W=W, DW=DW, CW=CW, H=H):
            res = []
            for w in sorted({W[t] for t in group}, reverse=True):
                res += _rank([t for t in group if W[t] == w], W, DW, CW, H, tie_rng, same_div)
            return res
        for c in ("AFC", "NFC"):
            winners, others = [], []
            for (cc, _), members in divs.items():
                if cc != c:
                    continue
                o_ = ordered(members, True)
                winners.append(o_[0])
                others += o_   # keep division order for the wild-card step
            for w in winners:
                won_div[w] += 1
                made[w] += 1
            top[ordered(winners, False)[0]] += 1
            # wild cards: only the best remaining team of each division can be in a tie group at a time
            pool = [t for t in others if t not in winners]
            rank_in_div = {t: i for i, t in enumerate(others)}
            picks = []
            while len(picks) < 3:
                cand = [t for t in pool if t not in picks]
                best_w = max(W[t] for t in cand)
                tied = [t for t in cand if W[t] == best_w]
                # one team per division: the one ranked highest in its division
                per_div = {}
                for t in tied:
                    dv = div[T[t]]
                    if dv not in per_div or rank_in_div[t] < rank_in_div[per_div[dv]]:
                        per_div[dv] = t
                picks.append(_rank(list(per_div.values()), W, DW, CW, H, tie_rng, False)[0])
            for t in picks:
                made[t] += 1
    res = {}
    for t in T:
        i = ix[t]
        res[t] = {"wins_now": float(W0[i]), "mean_wins": round(float(Wall[:, i].mean()), 2),
                  "wins_p10": float(np.percentile(Wall[:, i], 10)), "wins_p90": float(np.percentile(Wall[:, i], 90)),
                  "playoffs": round(made[i] / n, 4), "division": round(won_div[i] / n, 4), "top_seed": round(top[i] / n, 4)}
    return {"sims": n, "games_left": int(len(fut)), "teams": res}
