"""
Embedding explorer: 2-D maps of a model version's film vectors, plus nearest neighbours.

Spaces
------
content   the full content vector the recommender uses (all feature blocks, weighted, L2-normalised)
text      the sentence-transformer overview embedding block alone
genre / cast / director / keywords / language   one feature block alone
collab    the ALS item factors (films with enough ratings only)

Projections (PCA, t-SNE) are cached per version under <version>/projections/,
so each map is computed once. Neighbours are computed in the original
high-dimensional space (cosine), not on the 2-D map.
"""
import json
import threading
import time

import joblib
import numpy as np
from scipy import sparse
from sqlalchemy import text

from src.ml import registry
from src.models import engine

SPACES = {
    "content":  {"title": "Full content vector", "prefix": None},
    "text":     {"title": "Overview text (sentence-transformer)", "prefix": "text_"},
    "genre":    {"title": "Genres", "prefix": "genre_"},
    "cast":     {"title": "Cast", "prefix": "cast_"},
    "director": {"title": "Director", "prefix": "dir_"},
    "keywords": {"title": "Keywords", "prefix": "kw_"},
    "language": {"title": "Language", "prefix": "lang_"},
    "collab":   {"title": "Collaborative (ALS ratings)", "prefix": None},
}
METHODS = {"pca": "PCA (linear, fast)", "tsne": "t-SNE (local clusters)"}

_locks: dict[str, threading.Lock] = {}
_locks_guard = threading.Lock()
_vec_cache: dict[tuple, tuple] = {}


def _lock(key: str) -> threading.Lock:
    with _locks_guard:
        return _locks.setdefault(key, threading.Lock())


def _resolve(version: str | None) -> str:
    vid = version or registry.get_active_id()
    if not vid or not registry.version_dir(vid).exists():
        raise ValueError(f"Unknown model version: {version!r}")
    return vid


def available_spaces(vid: str) -> list[dict]:
    d = registry.version_dir(vid)
    names = joblib.load(d / "feature_names.pkl") if (d / "feature_names.pkl").exists() else None
    out = []
    for key, sp in SPACES.items():
        if key == "content":
            ok = (d / "content_matrix.pkl").exists()
            dims = None
        elif key == "collab":
            ok = (d / "als_model.pkl").exists() and (d / "collab_movie_ids.pkl").exists()
            dims = None
        else:
            dims = sum(1 for n in names if n.startswith(sp["prefix"])) if names is not None else 0
            ok = dims > 0
        if ok:
            out.append({"id": key, "title": sp["title"], "dims": dims})
    return out


def _vectors(vid: str, space: str) -> tuple[np.ndarray, np.ndarray]:
    """(movie_ids, dense L2-normalised vectors) for one space; films with an all-zero vector are dropped."""
    if space not in SPACES:
        raise ValueError(f"Unknown space: {space!r}")
    key = (vid, space)
    if key in _vec_cache:
        return _vec_cache[key]
    d = registry.version_dir(vid)
    if space == "collab":
        model = joblib.load(d / "als_model.pkl")
        ids = np.asarray([int(m) for m in joblib.load(d / "collab_movie_ids.pkl")])
        X = np.asarray(model.user_factors, dtype=np.float32)   # rows are films (films x users matrix)
        if hasattr(X, "to_numpy"):
            X = X.to_numpy()
    elif space == "content":
        X = joblib.load(d / "content_matrix.pkl")
        ids = np.asarray([int(m) for m in joblib.load(d / "content_movie_ids.pkl")])
    else:
        names = joblib.load(d / "feature_names.pkl")
        cols = [i for i, n in enumerate(names) if n.startswith(SPACES[space]["prefix"])]
        if not cols:
            raise ValueError(f"This version has no {space} block")
        X = sparse.csr_matrix(joblib.load(d / "feature_matrix.pkl"))[:, cols]
        ids = np.asarray([int(m) for m in joblib.load(d / "movie_ids.pkl")])
    X = X.toarray() if sparse.issparse(X) else np.asarray(X)
    X = X.astype(np.float32)
    norms = np.linalg.norm(X, axis=1)
    keep = norms > 1e-9
    X = X[keep] / norms[keep, None]
    ids = ids[keep]
    if len(_vec_cache) > 12:
        _vec_cache.clear()
    _vec_cache[key] = (ids, X)
    return ids, X


def _project(X: np.ndarray, method: str) -> tuple[np.ndarray, dict]:
    from sklearn.decomposition import PCA
    n = X.shape[0]
    if n < 3:
        return np.zeros((n, 2)), {}
    if method == "pca":
        p = PCA(n_components=2, random_state=0).fit(X)
        return p.transform(X), {"explained_variance": [round(float(v), 4) for v in p.explained_variance_ratio_]}
    if method == "tsne":
        from sklearn.manifold import TSNE
        Z = PCA(n_components=min(50, X.shape[1], n - 1), random_state=0).fit_transform(X) if X.shape[1] > 50 else X
        perplexity = float(max(2, min(30, (n - 1) / 3)))
        Y = TSNE(n_components=2, perplexity=perplexity, init="pca", learning_rate="auto",
                 random_state=0).fit_transform(Z)
        return Y, {"perplexity": perplexity}
    raise ValueError(f"Unknown method: {method!r}")


def _preservation(X: np.ndarray, Y: np.ndarray, k: int = 10, sample: int = 300) -> float | None:
    """Share of each film's k nearest neighbours (cosine, full space) that are also its k nearest on the map."""
    n = X.shape[0]
    if n <= k + 1:
        return None
    rows = np.random.default_rng(0).choice(n, min(sample, n), replace=False)
    hits = 0
    for r in rows:
        hi = X @ X[r]
        hi[r] = -np.inf
        lo = -np.sum((Y - Y[r]) ** 2, axis=1)
        lo[r] = -np.inf
        hits += len(set(np.argpartition(-hi, k)[:k]) & set(np.argpartition(-lo, k)[:k]))
    return round(hits / (len(rows) * k), 4)


def _metadata(ids) -> dict[int, dict]:
    if len(ids) == 0:
        return {}
    with engine.connect() as c:
        rows = c.execute(text("""
            SELECT m.id, m.title, substr(m.release_date, 1, 4) AS year, m.original_language,
                   m.popularity, m.vote_average, m.poster_path, col.name AS collection,
                   (SELECT group_concat(g.name, '|') FROM movie_genres mg JOIN genres g ON g.id = mg.genre_id
                     WHERE mg.movie_id = m.id) AS genres
            FROM movies m LEFT JOIN collections col ON col.id = m.collection_id
        """)).mappings().all()
    return {r["id"]: dict(r) for r in rows}


def projection(version: str | None, space: str, method: str) -> dict:
    vid = _resolve(version)
    if method not in METHODS:
        raise ValueError(f"Unknown method: {method!r}")
    cache = registry.version_dir(vid) / "projections" / f"{space}-{method}.json"
    with _lock(f"{vid}/{space}/{method}"):
        if cache.exists():
            proj = json.loads(cache.read_text())
        else:
            ids, X = _vectors(vid, space)
            started = time.time()
            Y, info = _project(X, method)
            if len(Y):
                Y = (Y - Y.mean(0)) / (np.abs(Y - Y.mean(0)).max() or 1.0)   # into [-1, 1]
            proj = {
                "ids": [int(i) for i in ids],
                "xy": [[round(float(a), 5), round(float(b), 5)] for a, b in Y],
                "dims": int(X.shape[1]),
                "info": {**info, "neighbour_preservation@10": _preservation(X, np.asarray(Y)),
                         "seconds": round(time.time() - started, 1)},
            }
            cache.parent.mkdir(exist_ok=True)
            cache.write_text(json.dumps(proj))
    meta = _metadata(proj["ids"])
    points = []
    for mid, (x, y) in zip(proj["ids"], proj["xy"]):
        m = meta.get(mid) or {}
        points.append({
            "id": mid, "x": x, "y": y, "title": m.get("title") or f"#{mid}", "year": m.get("year"),
            "lang": m.get("original_language"), "genres": (m.get("genres") or "").split("|") if m.get("genres") else [],
            "popularity": m.get("popularity"), "rating": m.get("vote_average"),
            "poster": m.get("poster_path"), "collection": m.get("collection"),
        })
    return {"version": vid, "space": space, "method": method, "dims": proj["dims"],
            "info": proj["info"], "points": points}


def neighbours(version: str | None, space: str, movie_id: int, k: int = 12) -> dict:
    vid = _resolve(version)
    ids, X = _vectors(vid, space)
    where = np.nonzero(ids == movie_id)[0]
    if not len(where):
        return {"movie_id": movie_id, "space": space, "neighbours": [], "missing": True}
    r = int(where[0])
    sims = X @ X[r]
    sims[r] = -np.inf
    k = max(1, min(int(k), 50, len(ids) - 1))
    top = np.argpartition(-sims, k)[:k]
    top = top[np.argsort(-sims[top])]
    meta = _metadata([int(ids[i]) for i in top])
    return {"movie_id": movie_id, "space": space, "neighbours": [
        {"id": int(ids[i]), "score": round(float(sims[i]), 4), "title": (meta.get(int(ids[i])) or {}).get("title"),
         "year": (meta.get(int(ids[i])) or {}).get("year")}
        for i in top]}


def options() -> dict:
    vid = registry.get_active_id()
    return {
        "active": vid,
        "versions": [{"id": v["id"], "label": v.get("label"), "active": v["active"]}
                     for v in registry.list_versions() if v.get("complete")],
        "spaces": available_spaces(vid) if vid else [],
        "methods": [{"id": k, "title": v} for k, v in METHODS.items()],
    }
