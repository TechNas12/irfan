"""
Reference rankers the hybrid recommender has to beat.

Every ranker returns an ordered list of movie ids (best first), skipping the
ids in `exclude`, at most `n` long.
"""
import random

import numpy as np


class RandomRanker:
    def __init__(self, catalog_ids, seed=0):
        self.ids = list(catalog_ids)
        self.rng = random.Random(seed)

    def rank(self, exclude=(), n=100):
        exclude = set(exclude)
        pool = [m for m in self.ids if m not in exclude]
        return self.rng.sample(pool, min(n, len(pool)))


class PopularityRanker:
    """Most popular first: the 'no personalisation at all' baseline."""
    def __init__(self, popularity: dict):
        self.order = [m for m, _ in sorted(popularity.items(), key=lambda kv: kv[1], reverse=True)]

    def rank(self, exclude=(), n=100):
        exclude = set(exclude)
        out = []
        for m in self.order:
            if m not in exclude:
                out.append(m)
                if len(out) >= n:
                    break
        return out


class CollabRanker:
    """
    Pure ALS: cosine between movie embeddings. For an anchor, the anchor's
    embedding; for a user, the mean of their liked movies' embeddings.
    Only covers movies that have ratings.
    """
    def __init__(self, collab_model, collab_ids):
        f = np.asarray(collab_model.user_factors, dtype=np.float64)
        norms = np.linalg.norm(f, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        self.factors = f / norms
        self.ids = [int(m) for m in collab_ids]
        self.index = {m: i for i, m in enumerate(self.ids)}

    def _rank_vector(self, vec, exclude, n):
        scores = self.factors @ vec
        out = []
        for i in np.argsort(-scores):
            m = self.ids[i]
            if m not in exclude:
                out.append(m)
                if len(out) >= n:
                    break
        return out

    def rank_for_anchor(self, anchor, exclude=(), n=100):
        if anchor not in self.index:
            return []
        exclude = set(exclude) | {anchor}
        return self._rank_vector(self.factors[self.index[anchor]], exclude, n)

    def rank_for_user(self, liked_ids, exclude=(), n=100):
        rows = [self.index[m] for m in liked_ids if m in self.index]
        if not rows:
            return []
        vec = self.factors[rows].mean(axis=0)
        return self._rank_vector(vec, set(exclude) | set(liked_ids), n)
