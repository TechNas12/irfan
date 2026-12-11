import numpy as np
import joblib
from pathlib import Path
from scipy.sparse import csr_matrix
from implicit.als import AlternatingLeastSquares
from src.models import SessionLocal, Rating
from src.utils.logger import log
from sklearn.metrics.pairwise import cosine_similarity


from config.settings import BASELINE_ARTIFACTS_DIR as ARTIFACTS_DIR
MIN_RATING     = 4.0    # only treat ratings >= 4.0 as positive signal
ALS_FACTORS    = 50     # embedding dimensions
ALS_ITERATIONS = 20     # training passes
ALS_REGULARIZE = 0.1    # prevents overfitting


def load_ratings():
    """Returns every rating as a list of (movie_id, user_id, rating) tuples."""
    session = SessionLocal()
    try:
        return [tuple(r) for r in session.query(Rating.movie_id, Rating.user_id, Rating.rating).all()]
    finally:
        session.close()


def build_interaction_matrix(rows=None, min_rating: float = None):
    """
    Loads ratings from DB (or uses the given (movie_id, user_id, rating) rows,
    e.g. an evaluation train split), filters to >= 4.0,
    returns a (n_movies x n_users) sparse matrix
    plus index maps to look up movie_id and user_id from row/col index.
    """
    if rows is None:
        log("📦 Loading ratings from DB...")
        rows = load_ratings()

    log(f"   Loaded {len(rows):,} ratings")

    # Filter to positive signals only
    min_rating = MIN_RATING if min_rating is None else min_rating
    positive = [(mid, uid, r) for mid, uid, r in rows if r >= min_rating]
    log(f"   Positive ratings (>= {min_rating}) : {len(positive):,}")

    # Build index maps — model needs integer indices not raw IDs
    movie_ids = sorted(set(mid for mid, _, _ in positive))
    user_ids  = sorted(set(uid for _, uid, _ in positive))

    movie_to_idx = {mid: i for i, mid in enumerate(movie_ids)}
    user_to_idx  = {uid: i for i, uid in enumerate(user_ids)}

    # Build sparse matrix
    log("   Building sparse interaction matrix...")
    row_indices  = [movie_to_idx[mid] for mid, _, _ in positive]
    col_indices  = [user_to_idx[uid]  for _, uid, _ in positive]
    confidence   = [r for _, _, r in positive]   # rating as confidence weight

    matrix = csr_matrix(
        (confidence, (row_indices, col_indices)),
        shape=(len(movie_ids), len(user_ids))
    )

    log(f"✅ Interaction matrix ready")
    log(f"   Shape    : {matrix.shape}")
    log(f"   Non-zero : {matrix.nnz:,}")

    return matrix, movie_ids, user_ids, movie_to_idx, user_to_idx


def train_collab_model(matrix, random_state=None, show_progress=True,
                       factors: int = None, iterations: int = None, regularization: float = None):
    """Trains ALS on the interaction matrix."""
    factors        = factors or ALS_FACTORS
    iterations     = iterations or ALS_ITERATIONS
    regularization = ALS_REGULARIZE if regularization is None else regularization
    log(f"\n🧠 Training ALS model...")
    log(f"   Factors    : {factors}")
    log(f"   Iterations : {iterations}")
    log(f"   Regularize : {regularization}")

    model = AlternatingLeastSquares(
        factors         = factors,
        iterations      = iterations,
        regularization  = regularization,
        use_gpu         = False,
        random_state    = random_state,
    )
    model.fit(matrix, show_progress=show_progress)
    log("✅ ALS training complete")
    return model


def save_collab_artifacts(model, movie_ids, user_ids, movie_to_idx, user_to_idx, out_dir: Path = None):
    out_dir = Path(out_dir or ARTIFACTS_DIR)
    out_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(model,         out_dir / "als_model.pkl")
    joblib.dump(movie_ids,     out_dir / "collab_movie_ids.pkl")
    joblib.dump(user_ids,      out_dir / "collab_user_ids.pkl")
    joblib.dump(movie_to_idx,  out_dir / "collab_movie_to_idx.pkl")
    joblib.dump(user_to_idx,   out_dir / "collab_user_to_idx.pkl")
    log(f"💾 Saved collab artifacts to {out_dir}")


def run_collab_pipeline(out_dir: Path = None, min_rating: float = None, factors: int = None,
                        iterations: int = None, regularization: float = None):
    matrix, movie_ids, user_ids, movie_to_idx, user_to_idx = build_interaction_matrix(min_rating=min_rating)
    model = train_collab_model(matrix, show_progress=False, factors=factors,
                               iterations=iterations, regularization=regularization)
    save_collab_artifacts(model, movie_ids, user_ids, movie_to_idx, user_to_idx, out_dir)
    return model, movie_ids, movie_to_idx

def find_similar_movies(query_tmdb_id: int, n: int = 10):
    """
    Given a TMDB movie ID, returns the top-n most similar movies
    using collaborative filtering embeddings.
    """
    model        = joblib.load(ARTIFACTS_DIR / "als_model.pkl")
    movie_ids    = joblib.load(ARTIFACTS_DIR / "collab_movie_ids.pkl")
    movie_to_idx = joblib.load(ARTIFACTS_DIR / "collab_movie_to_idx.pkl")

    if query_tmdb_id not in movie_to_idx:
        return []

    # Get the learned embedding matrix — shape (n_movies, factors)
    item_factors = model.user_factors   # numpy array, only 

    # Get query vector
    query_idx    = movie_to_idx[query_tmdb_id]
    query_vector = item_factors[query_idx].reshape(1, -1)

    # Cosine similarity against all movies
    similarities = cosine_similarity(query_vector, item_factors)[0]

    # Sort by similarity descending, skip the query movie itself
    ranked = np.argsort(similarities)[::-1]
    idx_to_movie = {i: mid for mid, i in movie_to_idx.items()}

    results = []
    for idx in ranked:
        mid = idx_to_movie[idx]
        if mid == query_tmdb_id:
            continue
        results.append((mid, float(similarities[idx])))
        if len(results) >= n:
            break

    return results
