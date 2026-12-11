import math

import numpy as np
import pytest

from src.ml.evaluation import metrics as M
from src.ml.evaluation.splits import leave_one_out, to_app_scale


# ── Ranking metrics ──────────────────────────────────────────────────
def test_hit_rate():
    assert M.hit_rate_at_k([1, 2, 3], {3}, 3) == 1.0
    assert M.hit_rate_at_k([1, 2, 3], {3}, 2) == 0.0


def test_precision_recall():
    ranked, rel = [1, 2, 3, 4], {2, 4, 9}
    assert M.precision_at_k(ranked, rel, 4) == 0.5
    assert M.recall_at_k(ranked, rel, 4) == pytest.approx(2 / 3)
    assert M.recall_at_k(ranked, set(), 4) == 0.0


def test_ndcg():
    # single relevant item at rank 2 -> 1/log2(3)
    assert M.ndcg_at_k([5, 7, 9], {7}, 3) == pytest.approx(1 / math.log2(3))
    # perfect ordering = 1
    assert M.ndcg_at_k([1, 2, 3], {1, 2}, 3) == pytest.approx(1.0)
    assert M.ndcg_at_k([1, 2, 3], {9}, 3) == 0.0


def test_mrr():
    assert M.mrr([4, 5, 6], {6}) == pytest.approx(1 / 3)
    assert M.mrr([4, 5, 6], {7}) == 0.0


# ── Beyond accuracy ──────────────────────────────────────────────────
def test_coverage():
    assert M.catalog_coverage([[1, 2], [2, 3]], 10) == pytest.approx(0.3)


def test_diversity():
    a, b = np.array([1.0, 0.0]), np.array([0.0, 1.0])
    assert M.intra_list_diversity([1, 2], {1: a, 2: b}) == pytest.approx(1.0)
    assert M.intra_list_diversity([1, 3], {1: a, 3: a}) == pytest.approx(0.0)
    assert M.intra_list_diversity([1], {1: a}) is None


def test_novelty_and_popularity_bias():
    assert M.novelty([1, 2], {1: 0.5, 2: 0.25}) == pytest.approx(1.5)
    assert M.popularity_bias([1, 2], {1: 1.0, 2: 0.0}) == pytest.approx(0.5)


def test_constraint_satisfaction():
    assert M.constraint_satisfaction([1, 2, 3, 4], lambda m: m % 2 == 0) == 0.5
    assert M.constraint_satisfaction([], lambda m: True) is None


# ── Split ────────────────────────────────────────────────────────────
ROWS = [
    # user 1: 4 positives, 1 negative
    (10, 1, 5.0), (11, 1, 4.0), (12, 1, 4.5), (13, 1, 4.0), (14, 1, 2.0),
    # user 2: only 2 positives -> not eligible
    (10, 2, 5.0), (11, 2, 4.0),
    # user 3: 3 positives
    (12, 3, 4.0), (13, 3, 5.0), (15, 3, 4.5),
]


def test_split_no_leakage_and_deterministic():
    s1 = leave_one_out(ROWS, seed=7)
    s2 = leave_one_out(ROWS, seed=7)
    assert s1.held_out == s2.held_out
    assert s1.test_users == [1, 3]
    for u, m in s1.held_out.items():
        assert (m, u) not in {(mm, uu) for mm, uu, _ in s1.train_rows}
        assert m not in {mm for mm, _ in s1.user_train[u]}
        rating = next(r for mm, uu, r in ROWS if mm == m and uu == u)
        assert rating >= 4.0
    # every non-held-out row is kept (user 2 untouched)
    assert len(s1.train_rows) == len(ROWS) - 2


def test_split_max_users():
    s = leave_one_out(ROWS, seed=1, max_users=1)
    assert len(s.test_users) == 1
    assert len(s.train_rows) == len(ROWS) - 1


def test_app_scale():
    assert to_app_scale(0.5) == 1.0
    assert to_app_scale(4.0) == 8.0
    assert to_app_scale(5.0) == 10.0
