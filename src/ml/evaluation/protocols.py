"""
Offline evaluation protocols.

A protocol is a list of cases (query, relevant ids, ids to exclude) and a set
of variants (name -> ranking function). Every variant answers every case, and
accuracy, beyond-accuracy and latency metrics are aggregated per variant.

  personalised  leave-one-out on MovieLens users: profile = train ratings,
                target = the held-out liked movie (recommend_for_user)
  item_to_item  anchor = one of the user's liked train movies,
                target = the held-out liked movie (recommend)
  collection    anchor = a movie in a TMDB collection,
                targets = the other movies of that collection (recommend).
                Needs no ratings, so it also covers the content-only part
                of the catalog.
  filters       fixed filter requests; checks that results honour them
"""
import math
import random
import time
from dataclasses import dataclass

import numpy as np

from src.ml.evaluation import metrics as M
from src.ml.evaluation.splits import POSITIVE_THRESHOLD, to_app_scale

DEPTH = 100   # how deep each variant ranks; MRR is MRR@DEPTH


@dataclass
class Case:
    query:    object     # anchor id, or a user profile
    relevant: set
    exclude:  set


# ── Context for beyond-accuracy metrics ──────────────────────────────
class BeyondAccuracyContext:
    """
    Uses catalog metadata only (genres, popularity), so the numbers stay
    comparable across retrains that change the feature matrix.
    """
    def __init__(self, catalog):
        self.catalog_size = len(catalog.ids)
        all_genres = sorted(catalog.genre_movies)
        gidx = {g: i for i, g in enumerate(all_genres)}
        self.genre_vectors = {}
        for mid, gs in catalog.genres.items():
            v = np.zeros(len(all_genres))
            for g in gs:
                v[gidx[g]] = 1.0
            n = np.linalg.norm(v)
            if n:
                self.genre_vectors[mid] = v / n

        total = sum(catalog.popularity.values()) or 1.0
        self.pop_share = {m: p / total for m, p in catalog.popularity.items()}
        order = sorted(catalog.popularity, key=catalog.popularity.get)
        denom = max(len(order) - 1, 1)
        self.pop_percentile = {m: i / denom for i, m in enumerate(order)}


# ── Generic runner ───────────────────────────────────────────────────
def run_ranking_protocol(cases, variants, ks, ctx, diversity_k=10):
    """
    cases    : list[Case]
    variants : {name: fn(query, exclude, n) -> ranked ids}
    Returns {variant: {metric: value}}.
    """
    out = {}
    for name, fn in variants.items():
        per_metric = {f"{m}@{k}": [] for k in ks for m in ("hr", "recall", "ndcg", "precision")}
        per_metric["mrr"] = []
        latencies, top_lists, ild, nov, pop, empty = [], [], [], [], [], 0

        for case in cases:
            t0 = time.perf_counter()
            ranked = fn(case.query, case.exclude, DEPTH)
            latencies.append((time.perf_counter() - t0) * 1000)
            ranked = [m for m in ranked if m not in case.exclude]
            if not ranked:
                empty += 1

            for k in ks:
                per_metric[f"hr@{k}"].append(M.hit_rate_at_k(ranked, case.relevant, k))
                per_metric[f"recall@{k}"].append(M.recall_at_k(ranked, case.relevant, k))
                per_metric[f"ndcg@{k}"].append(M.ndcg_at_k(ranked, case.relevant, k))
                per_metric[f"precision@{k}"].append(M.precision_at_k(ranked, case.relevant, k))
            per_metric["mrr"].append(M.mrr(ranked, case.relevant))

            top = ranked[:diversity_k]
            top_lists.append(top)
            ild.append(M.intra_list_diversity(top, ctx.genre_vectors))
            nov.append(M.novelty(top, ctx.pop_share))
            pop.append(M.popularity_bias(top, ctx.pop_percentile))

        res = {k: M.mean(v) for k, v in per_metric.items()}
        res.update({
            "coverage@10":        M.catalog_coverage(top_lists, ctx.catalog_size),
            "diversity@10":       M.mean(ild),
            "novelty@10":         M.mean(nov),
            "popularity_pct@10":  M.mean(pop),
            "empty_rate":         empty / len(cases) if cases else None,
            "latency_p50_ms":     M.percentile(latencies, 50),
            "latency_p95_ms":     M.percentile(latencies, 95),
            "n_cases":            len(cases),
        })
        out[name] = res
    return out


# ── Case builders ────────────────────────────────────────────────────
def personalised_cases(split):
    """Profile = the user's train ratings on the app's 1-10 scale."""
    cases = []
    for u in split.test_users:
        train = split.user_train[u]
        profile = [{"movie_id": m, "rating": to_app_scale(r)} for m, r in train]
        cases.append(Case(profile, {split.held_out[u]}, {m for m, _ in train}))
    return cases


def item_to_item_cases(split, seed=42):
    rng = random.Random(seed)
    cases = []
    for u in split.test_users:
        train = split.user_train[u]
        liked = sorted(m for m, r in train if r >= POSITIVE_THRESHOLD)
        anchor = rng.choice(liked)
        cases.append(Case(anchor, {split.held_out[u]}, {m for m, _ in train}))
    return cases


def collection_cases(catalog):
    members = {}
    for mid, coll in catalog.collection.items():
        members.setdefault(coll, set()).add(mid)
    cases = []
    for coll, mids in sorted(members.items()):
        if len(mids) < 2:
            continue
        for anchor in sorted(mids):
            cases.append(Case(anchor, mids - {anchor}, {anchor}))
    return cases


# ── Filter compliance ────────────────────────────────────────────────
FILTER_CASES = [
    {"name": "lang=hi",               "filters": {"languages": ["hi"]}},
    {"name": "lang=ta+genre=action",  "filters": {"languages": ["ta"], "genres": ["Action"]}},
    {"name": "genre=comedy,2015+",    "filters": {"genres": ["Comedy"], "year_from": 2015}},
    {"name": "lang=gu,1990-2005",     "filters": {"languages": ["gu"], "year_from": 1990, "year_to": 2005}},
    {"name": "impossible (lang=xx)",  "filters": {"languages": ["xx"]}},
]


def _matches(catalog, mid, filters):
    langs = filters.get("languages") or ([filters["language"]] if filters.get("language") else [])
    if langs and catalog.language.get(mid) not in langs:
        return False
    if filters.get("genres"):
        wanted = {g.lower() for g in filters["genres"]}
        if not (catalog.genres.get(mid, set()) & wanted):
            return False
    y = catalog.release_year.get(mid)
    if filters.get("year_from") and (y is None or y < filters["year_from"]):
        return False
    if filters.get("year_to") and (y is None or y > filters["year_to"]):
        return False
    return True


def filter_protocol(recommender, catalog, anchors, n=20):
    """
    Discover mode (no anchor) and anchored mode for each filter case.
    satisfaction = share of returned items that match the filter.
    """
    out = {}
    for case in FILTER_CASES:
        f = case["filters"]
        row = {}
        recs = [r["movie_id"] for r in recommender.recommend(filters=f, n=n)]
        row["discover_satisfaction"] = M.constraint_satisfaction(recs, lambda m: _matches(catalog, m, f))
        row["discover_returned"] = len(recs)
        anchored = []
        for a in anchors:
            recs = [r["movie_id"] for r in recommender.recommend(anchor_movie_id=a, filters=f, n=n)]
            anchored.append(M.constraint_satisfaction(recs, lambda m: _matches(catalog, m, f)))
        row["anchored_satisfaction"] = M.mean(anchored)
        out[case["name"]] = row
    return out
