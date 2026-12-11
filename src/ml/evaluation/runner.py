"""
Offline evaluation runner, shared by run_evaluate.py and the admin console.

The collaborative model is retrained in memory on a leave-one-out train split,
so held-out ratings never leak into the scores. Content artifacts are read from
`content_dir` (default: the active model version).
"""
import time
from datetime import datetime
from pathlib import Path

import joblib

from src.ml import registry
from src.ml.catalog import CatalogIndex
from src.ml.collab_model import build_interaction_matrix, load_ratings, train_collab_model
from src.ml.evaluation import protocols as P
from src.ml.evaluation import report as R
from src.ml.evaluation.baselines import CollabRanker, PopularityRanker, RandomRanker
from src.ml.evaluation.splits import leave_one_out
from src.ml.recommender import COLLAB_WEIGHT, HybridRecommender
from src.utils.logger import log

ALL_PROTOCOLS = ["personalised", "item_to_item", "collab_weight_grid", "collection", "filters"]
WEIGHT_GRID   = [0.1, 0.2, 0.3, 0.4, 0.6, 0.8]


def ids_of(results):
    return [r["movie_id"] for r in results]


def evaluate(content_dir=None, protocols=None, ks=(10, 20), max_users=2000, seed=42, label=None,
             collab_weight=None, als_params=None, min_rating=None, save=True, progress_cb=None):
    """Returns (report_dict, saved_json_path_or_None)."""
    done = [0]

    def _step(name):
        if progress_cb:
            progress_cb(done[0] / max(len(protocols), 1), f"Evaluating: {name}")
        done[0] += 1

    protocols = list(protocols or ALL_PROTOCOLS)
    ks = list(ks)
    started = time.time()
    content_dir = Path(content_dir) if content_dir else registry.active_dir()
    collab_weight = COLLAB_WEIGHT if collab_weight is None else collab_weight
    als_params = als_params or {}

    log("📊 Recommender evaluation")
    catalog = CatalogIndex.load()
    ctx = P.BeyondAccuracyContext(catalog)

    # ── Split + collab model trained on train rows only ──────────────
    rows = load_ratings()
    split = leave_one_out(rows, seed=seed, max_users=max_users)
    log(f"   Ratings {len(rows):,} · test users {len(split.test_users):,} · catalog {len(catalog.ids):,}")
    matrix, collab_ids, *_ = build_interaction_matrix(split.train_rows, min_rating=min_rating)
    als = train_collab_model(matrix, random_state=seed, show_progress=False, **als_params)

    content = {
        "content_matrix": joblib.load(content_dir / "content_matrix.pkl"),
        "content_ids":    joblib.load(content_dir / "content_movie_ids.pkl"),
    }
    hybrid       = HybridRecommender({**content, "collab_model": als, "collab_ids": collab_ids},
                                    collab_weight=collab_weight, catalog=catalog)
    content_only = HybridRecommender({**content, "collab_model": None}, catalog=catalog)

    rnd    = RandomRanker(catalog.ids, seed=seed)
    popr   = PopularityRanker(catalog.popularity)
    collab = CollabRanker(als, collab_ids)

    results = {}

    if "personalised" in protocols:
        _step("personalised")
        log("\n👤 Personalised (leave-one-out)...")
        cases = P.personalised_cases(split)
        results["personalised"] = P.run_ranking_protocol(cases, {
            "random":      lambda q, ex, n: rnd.rank(ex, n),
            "popularity":  lambda q, ex, n: popr.rank(ex, n),
            "collab_user": lambda q, ex, n: collab.rank_for_user(
                [w["movie_id"] for w in q if w["rating"] >= 8.0], ex, n),
            "recommend_for_user": lambda q, ex, n: ids_of(
                hybrid.recommend_for_user(q, {}, [], n)),
        }, ks, ctx)

    item_cases = P.item_to_item_cases(split, seed=seed) if (
        "item_to_item" in protocols or "collab_weight_grid" in protocols) else []

    if "item_to_item" in protocols:
        _step("item_to_item")
        log("\n🎞️  Item-to-item...")
        results["item_to_item"] = P.run_ranking_protocol(item_cases, {
            "random":       lambda q, ex, n: rnd.rank(ex | {q}, n),
            "popularity":   lambda q, ex, n: popr.rank(ex | {q}, n),
            "collab_only":  lambda q, ex, n: collab.rank_for_anchor(q, ex, n),
            "content_only": lambda q, ex, n: ids_of(content_only.recommend(q, n=n, exclude_ids=list(ex))),
            "hybrid":       lambda q, ex, n: ids_of(hybrid.recommend(q, n=n, exclude_ids=list(ex))),
        }, ks, ctx)

    if "collab_weight_grid" in protocols:
        _step("collab_weight_grid")
        log("\n⚖️  Collab weight grid...")
        grid = {}
        for w in WEIGHT_GRID:
            rec = HybridRecommender({**content, "collab_model": als, "collab_ids": collab_ids}, collab_weight=w, catalog=catalog)
            grid[f"w={w}"] = (lambda r: lambda q, ex, n: ids_of(r.recommend(q, n=n, exclude_ids=list(ex))))(rec)
        results["collab_weight_grid"] = P.run_ranking_protocol(item_cases, grid, ks, ctx)
        results["collab_weight_grid_collection"] = P.run_ranking_protocol(
            P.collection_cases(catalog), grid, ks, ctx)

    if "collection" in protocols:
        _step("collection")
        log("\n📚 Collection ground truth...")
        cases = P.collection_cases(catalog)
        results["collection"] = P.run_ranking_protocol(cases, {
            "random":       lambda q, ex, n: rnd.rank(ex, n),
            "popularity":   lambda q, ex, n: popr.rank(ex, n),
            "content_only": lambda q, ex, n: ids_of(content_only.recommend(q, n=n)),
            "hybrid":       lambda q, ex, n: ids_of(hybrid.recommend(q, n=n)),
        }, ks, ctx)

    if "filters" in protocols:
        _step("filters")
        log("\n🔎 Filter compliance...")
        anchors = sorted(catalog.ids, key=lambda m: -catalog.popularity[m])[:20]
        results["filters"] = P.filter_protocol(hybrid, catalog, anchors)

    rep = {
        "meta": {
            "timestamp":     datetime.now().isoformat(timespec="seconds"),
            "label":         label,
            "seed":          seed,
            "ks":            ks,
            "test_users":    len(split.test_users),
            "catalog_size":  len(catalog.ids),
            "collab_movies": len(collab_ids),
            "collab_weight": collab_weight,
            "content_dir":   str(content_dir),
            "elapsed_s":     round(time.time() - started, 1),
        },
        "protocols": results,
    }
    path = R.save_report(rep, label) if save else None
    return rep, path
