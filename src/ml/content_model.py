import numpy as np
import joblib
from pathlib import Path
from sklearn.preprocessing import normalize
from src.utils.logger import log

from config.settings import BASELINE_ARTIFACTS_DIR as ARTIFACTS_DIR


def build_content_model(feature_matrix, movie_ids, out_dir: Path = None):
    out_dir = Path(out_dir or ARTIFACTS_DIR)
    """
    Normalizes the feature matrix so cosine similarity
    becomes a simple dot product at query time.
    Saves the normalized matrix and movie index to disk.
    """
    log("\n🔧 Building content model...")
    log(f"   Input matrix shape : {feature_matrix.shape}")

    # L2-normalize each row so dot product == cosine similarity
    normalized = normalize(feature_matrix, norm="l2")

    # Save artifacts
    out_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(normalized, out_dir / "content_matrix.pkl")
    joblib.dump(movie_ids,  out_dir / "content_movie_ids.pkl")

    log(f"✅ Content model ready")
    log(f"   Matrix shape       : {normalized.shape}")
    log(f"💾 Saved content artifacts to {out_dir}")

    return normalized


def find_similar_movies_content(query_tmdb_id: int, n: int = 10):
    """
    Given a TMDB movie ID, returns top-n similar movies
    using content-based feature similarity.
    """
    normalized = joblib.load(ARTIFACTS_DIR / "content_matrix.pkl")
    movie_ids  = joblib.load(ARTIFACTS_DIR / "content_movie_ids.pkl")

    # Build index map
    movie_to_idx = {mid: i for i, mid in enumerate(movie_ids)}

    if query_tmdb_id not in movie_to_idx:
        return []

    query_idx    = movie_to_idx[query_tmdb_id]
    query_vector = normalized[query_idx]

    # Dot product against all movies = cosine similarity
    scores = (normalized @ query_vector.T).toarray().flatten()

    # Rank and return top-n excluding the query movie itself
    ranked = np.argsort(scores)[::-1]

    results = []
    for idx in ranked:
        mid = int(movie_ids[idx])
        if mid == query_tmdb_id:
            continue
        results.append((mid, float(scores[idx])))
        if len(results) >= n:
            break

    return results


def run_content_pipeline(out_dir: Path = None):
    out_dir = Path(out_dir or ARTIFACTS_DIR)
    feature_matrix = joblib.load(out_dir / "feature_matrix.pkl")
    movie_ids      = joblib.load(out_dir / "movie_ids.pkl")
    build_content_model(feature_matrix, movie_ids, out_dir)