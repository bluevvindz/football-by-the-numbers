import math

import numpy as np
import pandas as pd

from fbn import model


def _m():
    return {"coef": {"home": 0.1, "logit_elo": 0.6, "epa_diff": 2.7, "rest_diff": 0.03},
            "elo": {"A": 1600.0, "B": 1500.0}, "epa": {"A": 0.05, "B": -0.02}, "hfa_elo": model.HFA}


def test_prob_neutral_is_symmetric():
    m = _m()
    p = model.prob(m, "A", "B", neutral=True)
    q = model.prob(m, "B", "A", neutral=True)
    assert math.isclose(p + q, 1.0, abs_tol=1e-9)
    assert p > 0.5


def test_home_field_helps():
    m = _m()
    assert model.prob(m, "B", "A") > model.prob(m, "B", "A", neutral=True)


def test_market_prob_removes_margin():
    g = pd.DataFrame({"home_moneyline": [-150.0, 120.0], "away_moneyline": [130.0, -140.0]})
    p = model.market_prob(g).to_numpy()
    assert np.all((p > 0) & (p < 1))
    assert p[0] > 0.5 > p[1]


def test_fit_logit_recovers_sign():
    rng = np.random.default_rng(0)
    x = rng.normal(size=4000)
    y = (rng.random(4000) < 1 / (1 + np.exp(-(0.2 + 1.5 * x)))).astype(float)
    w = model.fit_logit(x[:, None], y)
    assert 1.2 < w[1] < 1.8


def test_tiebreak_head_to_head_beats_coin_flip():
    import random

    from fbn.model import _rank
    # teams 0 and 1 tied; 1 swept 0 head-to-head, 0 has the better division record
    H = [[0, 0], [2, 0]]
    W, DW, CW = [12, 12], [5, 4], [9, 8]
    rng = random.Random(1)
    assert all(_rank([0, 1], W, DW, CW, H, rng, True)[0] == 1 for _ in range(200))


def test_tiebreak_three_team_wildcard_needs_a_sweep():
    import random

    from fbn.model import _rank
    # 0 beat 1, 1 beat 2, 2 beat 0: no sweep, so conference record decides (team 2 best)
    H = [[0, 1, 0], [0, 0, 1], [1, 0, 0]]
    W, DW, CW = [10, 10, 10], [0, 0, 0], [6, 7, 8]
    assert _rank([0, 1, 2], W, DW, CW, H, random.Random(1), False)[0] == 2


def test_score_leaves_pickems_out_of_winner_counts():
    import pandas as pd

    from fbn.model import score
    df = pd.DataFrame({"y": [1.0, 0.0, 1.0], "p": [0.5, 0.3, 0.7]})
    r = score(df, "p")
    assert r["picked"] == 2 and r["right"] == 2 and r["games"] == 3


def test_kickoff_without_a_time_is_not_logged():
    from fbn.export import kickoff
    assert kickoff("2027-09-09", "TBD") is None
    assert kickoff("2027-09-09", float("nan")) is None
    assert kickoff("2027-09-09", "20:20").hour == 20
