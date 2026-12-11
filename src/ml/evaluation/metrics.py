"""
Ranking and beyond-accuracy metrics.

Pure functions, no DB access. `ranked` is always an ordered list of movie
ids (best first) and `relevant` a set of movie ids the user/anchor should get.
"""
import math
from itertools import combinations

import numpy as np


# ── Accuracy ─────────────────────────────────────────────────────────
def hit_rate_at_k(ranked, relevant, k):
    """1.0 if any relevant item is in the top-k, else 0.0."""
    return 1.0 if any(mid in relevant for mid in ranked[:k]) else 0.0


def precision_at_k(ranked, relevant, k):
    if k <= 0:
        return 0.0
    return sum(1 for mid in ranked[:k] if mid in relevant) / k


def recall_at_k(ranked, relevant, k):
    if not relevant:
        return 0.0
    return sum(1 for mid in ranked[:k] if mid in relevant) / len(relevant)


def ndcg_at_k(ranked, relevant, k):
    """Binary-relevance NDCG@k."""
    if not relevant:
        return 0.0
    dcg = sum(
        1.0 / math.log2(i + 2)
        for i, mid in enumerate(ranked[:k]) if mid in relevant
    )
    ideal = sum(1.0 / math.log2(i + 2) for i in range(min(len(relevant), k)))
    return dcg / ideal if ideal else 0.0


def mrr(ranked, relevant):
    """Reciprocal rank of the first relevant item (0 if none is ranked)."""
    for i, mid in enumerate(ranked):
        if mid in relevant:
            return 1.0 / (i + 1)
    return 0.0


# ── Beyond accuracy ──────────────────────────────────────────────────
def catalog_coverage(rec_lists, catalog_size):
    """Share of the catalog that appears in at least one list."""
    if catalog_size <= 0:
        return 0.0
    seen = set()
    for recs in rec_lists:
        seen.update(recs)
    return len(seen) / catalog_size


def intra_list_diversity(recs, item_vectors):
    """
    1 - mean pairwise cosine similarity between the recommended items.
    item_vectors: {movie_id: 1-D L2-normalised numpy vector}. Items without
    a vector are skipped. Returns None when fewer than 2 items have vectors.
    """
    vecs = [item_vectors[m] for m in recs if m in item_vectors]
    if len(vecs) < 2:
        return None
    sims = [float(np.dot(a, b)) for a, b in combinations(vecs, 2)]
    return 1.0 - sum(sims) / len(sims)


def novelty(recs, popularity_share):
    """
    Mean self-information -log2(p) of recommended items, where p is the item's
    share of total popularity. Higher = less obvious recommendations.
    """
    vals = [-math.log2(popularity_share[m]) for m in recs if popularity_share.get(m, 0) > 0]
    return sum(vals) / len(vals) if vals else None


def popularity_bias(recs, popularity_percentile):
    """Mean popularity percentile (0-1) of the recommended items."""
    vals = [popularity_percentile[m] for m in recs if m in popularity_percentile]
    return sum(vals) / len(vals) if vals else None


def constraint_satisfaction(recs, predicate):
    """Share of recommended items for which predicate(movie_id) is True."""
    if not recs:
        return None
    return sum(1 for m in recs if predicate(m)) / len(recs)


def mean(values):
    vals = [v for v in values if v is not None]
    return sum(vals) / len(vals) if vals else None


def percentile(values, q):
    vals = [v for v in values if v is not None]
    return float(np.percentile(vals, q)) if vals else None
