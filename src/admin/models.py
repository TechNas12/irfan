"""Training, evaluation and promotion of model versions (admin console)."""
import shutil
import threading
import time
from datetime import datetime

from src.admin.jobs import handler
from src.ml import registry
from src.models import SessionLocal, Movie, Rating
from src.utils.logger import log

_serving_lock = threading.Lock()
_app = None   # FastAPI app, set at startup so jobs can hot-swap the recommender


def attach_app(app):
    global _app
    _app = app


def train_version(params: dict, progress=lambda f, m=None: None, cancelled=lambda: False,
                  created_by=None) -> str:
    """Train every artifact into a new registry version (not activated). Returns its id."""
    ok, why = registry.training_available()
    if not ok:
        raise RuntimeError(why)

    from src.ml.feature_extractor import extract_features
    from src.ml.feature_builder import build_features, save_features
    from src.ml.collab_model import run_collab_pipeline
    from src.ml.content_model import run_content_pipeline

    defaults = registry.default_params()
    p = {
        "weights": {**defaults["weights"], **(params.get("weights") or {})},
        "als": {**defaults["als"], **(params.get("als") or {})},
        "min_rating": params.get("min_rating", defaults["min_rating"]),
        "collab_weight": params.get("collab_weight", defaults["collab_weight"]),
        "sentence_model": defaults["sentence_model"],
    }
    vid = registry.new_version_id(params.get("label"))
    out = registry.version_dir(vid)
    out.mkdir(parents=True, exist_ok=False)
    started = time.time()
    session = SessionLocal()
    try:
        data_snapshot = {"movies": session.query(Movie).count(), "ratings": session.query(Rating).count()}
    finally:
        session.close()
    registry.write_meta(vid, {
        "id": vid, "label": params.get("label") or "Trained", "source": "train",
        "status": "training", "created_at": datetime.now().isoformat(timespec="seconds"),
        "created_by": created_by, "params": p, "data": data_snapshot,
    })
    try:
        log(f"🧠 Training version {vid}")
        progress(0.05, "Extracting features")
        df = extract_features()
        if cancelled():
            raise InterruptedError("cancelled")
        progress(0.15, "Building feature matrix (text embeddings take a while)")
        matrix, movie_ids, names = build_features(df, weights=p["weights"])
        save_features(matrix, movie_ids, names, out)
        if cancelled():
            raise InterruptedError("cancelled")
        progress(0.6, "Training ALS")
        run_collab_pipeline(out, min_rating=p["min_rating"], **p["als"])
        progress(0.8, "Building content model")
        run_content_pipeline(out)
    except BaseException:
        shutil.rmtree(out, ignore_errors=True)
        raise
    registry.update_meta(vid, status="ready", train_seconds=round(time.time() - started, 1),
                         shapes={"content": list(matrix.shape)})
    log(f"✅ Version {vid} ready")
    return vid


def evaluate_version(vid: str, eval_params: dict, progress=lambda f, m=None: None) -> dict:
    from src.ml.evaluation.runner import evaluate
    params = {**registry.default_params(), **(registry.read_meta(vid).get("params") or {})}
    protocols = eval_params.get("protocols") or ["personalised", "item_to_item", "collection", "filters"]
    rep, path = evaluate(
        content_dir=registry.version_dir(vid),
        protocols=protocols,
        ks=eval_params.get("ks") or [10, 20],
        max_users=int(eval_params.get("max_users") or 500),
        seed=int(eval_params.get("seed") or 42),
        label=vid,
        collab_weight=params["collab_weight"],
        als_params=params["als"],
        min_rating=params["min_rating"],
        progress_cb=progress,
    )
    import json
    (registry.version_dir(vid) / "eval.json").write_text(json.dumps(rep, indent=2, default=str), encoding="utf-8")
    registry.update_meta(vid, eval_summary=summarise(rep), eval_report=str(path) if path else None)
    return rep


HEADLINE_METRICS = ["hr@10", "ndcg@10", "recall@10", "mrr", "coverage@10", "diversity@10", "novelty@10"]


def summarise(rep: dict) -> dict:
    """Headline numbers per protocol (main variant) for the versions table."""
    main = {"personalised": "recommend_for_user", "item_to_item": "hybrid", "collection": "hybrid"}
    out = {}
    for proto, variant in main.items():
        m = (rep.get("protocols", {}).get(proto) or {}).get(variant)
        if m:
            out[proto] = {k: m[k] for k in HEADLINE_METRICS if isinstance(m.get(k), (int, float))}
    filters = rep.get("protocols", {}).get("filters")
    if isinstance(filters, dict):
        sats = [v.get("discover_satisfaction") for k, v in filters.items()
                if isinstance(v, dict) and "impossible" not in k and v.get("discover_satisfaction") is not None]
        if sats:
            out["filters"] = {"satisfaction": sum(sats) / len(sats)}
    return out


def promote(vid: str) -> dict:
    """Load a version and swap it in as the live recommender (no restart)."""
    if not registry.is_complete(vid):
        raise ValueError(f"Version {vid} is incomplete")
    with _serving_lock:
        started = time.time()
        rec = registry.load_recommender(vid)        # load fully before swapping
        registry.set_active(vid)
        if _app is not None:
            _app.state.recommender = rec
            _app.state.model_version = vid
        seconds = round(time.time() - started, 2)
        log(f"🚀 Promoted {vid} to production in {seconds}s")
        return {"version": vid, "load_seconds": seconds}


@handler("train")
def run_train_job(ctx, params: dict):
    vid = train_version(params, progress=lambda f, m=None: ctx.set_progress(f * (0.7 if params.get("evaluate") else 0.95), m),
                        cancelled=ctx.cancelled, created_by=ctx.user_id)
    result = {"version": vid}
    if params.get("evaluate"):
        ctx.check_cancel()
        rep = evaluate_version(vid, params.get("eval") or {},
                               progress=lambda f, m=None: ctx.set_progress(0.7 + 0.25 * f, m))
        result["eval_summary"] = summarise(rep)
    if params.get("promote"):
        result["promoted"] = promote(vid)
    return result


@handler("evaluate")
def run_evaluate_job(ctx, params: dict):
    vid = params.get("version") or registry.get_active_id()
    if not vid:
        raise ValueError("No model version to evaluate")
    rep = evaluate_version(vid, params, progress=lambda f, m=None: ctx.set_progress(f * 0.95, m))
    return {"version": vid, "eval_summary": summarise(rep)}
