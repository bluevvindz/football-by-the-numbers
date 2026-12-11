import math

import numpy as np
import pandas as pd

from fbn import model


def _m():
    return {"coef": {"intercept": 0.1, "logit_elo": 0.6, "epa_diff": 2.7, "rest_diff": 0.03},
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
