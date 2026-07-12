import numpy as np
import joblib
from pathlib import Path
from sklearn.preprocessing import normalize
from src.models import SessionLocal, Movie
from src.utils.logger import log

ARTIFACTS_DIR  = Path("data/ml_artifacts")
COLLAB_WEIGHT  = 0.6
CONTENT_WEIGHT = 0.4


class HybridRecommender:

    def __init__(self):
        log("📦 Loading recommendation artifacts...")

        # Content artifacts
        self.content_matrix  = joblib.load(ARTIFACTS_DIR / "content_matrix.pkl")
        self.content_ids     = joblib.load(ARTIFACTS_DIR / "content_movie_ids.pkl")
        self.content_id_map  = {mid: i for i, mid in enumerate(self.content_ids)}

        # Collaborative artifacts
        self.collab_model    = joblib.load(ARTIFACTS_DIR / "als_model.pkl")
        self.collab_ids      = joblib.load(ARTIFACTS_DIR / "collab_movie_ids.pkl")
        self.collab_id_map   = {mid: i for i, mid in enumerate(self.collab_ids)}
        self.collab_factors  = self.collab_model.user_factors  # movie embeddings

        log(f"   Content model      : {self.content_matrix.shape}")
        log(f"   Collab model       : {self.collab_factors.shape}")
        log("✅ Recommender ready")

    # ── Content similarity ───────────────────────────────────────────
    def _content_scores(self, query_tmdb_id: int) -> dict:
        """Returns {movie_id: content_score} for all movies."""
        if query_tmdb_id not in self.content_id_map:
            return {}

        idx          = self.content_id_map[query_tmdb_id]
        query_vector = self.content_matrix[idx]
        scores       = (self.content_matrix @ query_vector.T).toarray().flatten()

        return {
            int(self.content_ids[i]): float(scores[i])
            for i in range(len(self.content_ids))
        }

    # ── Collaborative similarity ─────────────────────────────────────
    def _collab_scores(self, query_tmdb_id: int) -> dict:
        """Returns {movie_id: collab_score} for rated movies only."""
        if query_tmdb_id not in self.collab_id_map:
            return {}

        from sklearn.metrics.pairwise import cosine_similarity
        idx          = self.collab_id_map[query_tmdb_id]
        query_vector = self.collab_factors[idx].reshape(1, -1)
        similarities = cosine_similarity(query_vector, self.collab_factors)[0]

        return {
            int(self.collab_ids[i]): float(similarities[i])
            for i in range(len(self.collab_ids))
        }

    # ── Preference query ─────────────────────────────────────────────
    def _preference_scores(self, filters: dict) -> dict:
        session = SessionLocal()
        try:
            query = session.query(Movie)

            if filters.get("languages"):
                query = query.filter(
                    Movie.original_language.in_(filters["languages"])
                )
            elif filters.get("language"):
                query = query.filter(
                    Movie.original_language == filters["language"]
                )
            if filters.get("year_from"):
                query = query.filter(
                    Movie.release_date >= f"{filters['year_from']}-01-01"
                )
            if filters.get("year_to"):
                query = query.filter(
                    Movie.release_date <= f"{filters['year_to']}-12-31"
                )

            movies = query.all()
            if not movies:
                return {}

            # Bayesian average — rewards high rating AND sufficient votes
            # C = mean rating across all candidates
            # m = minimum votes threshold for credibility
            ratings    = [m.vote_average for m in movies]
            C          = sum(ratings) / len(ratings)
            m          = 50  # minimum votes for credibility

            scores = {}
            for movie in movies:
                v = movie.popularity        # use popularity as vote count proxy
                R = movie.vote_average
                # Bayesian: pulls low-vote movies toward the mean
                bayesian = (v / (v + m)) * R + (m / (v + m)) * C
                scores[movie.id] = bayesian

            # Normalize to 0-1
            max_score = max(scores.values()) or 1.0
            return {mid: s / max_score for mid, s in scores.items()}

        finally:
            session.close()

    # ── Main recommend method ────────────────────────────────────────
    def recommend(
        self,
        anchor_movie_id: int  = None,
        filters:         dict = None,
        n:               int  = 10,
        exclude_ids:     list = None,
    ) -> list:
        """
        Returns top-n recommendations as list of dicts:
        [{"movie_id": int, "score": float, "source": str}, ...]

        anchor_movie_id : TMDB ID of a seed movie (optional)
        filters         : dict with keys: language, year_from, year_to, genres
        n               : number of results
        exclude_ids     : movie IDs to exclude (e.g. the anchor itself)
        """
        filters    = filters    or {}
        exclude    = set(exclude_ids or [])
        if anchor_movie_id:
            exclude.add(anchor_movie_id)

        # Get scores from each model
        content_scores = self._content_scores(anchor_movie_id) if anchor_movie_id else {}
        collab_scores  = self._collab_scores(anchor_movie_id)  if anchor_movie_id else {}
        pref_scores    = self._preference_scores(filters)       if filters else {}

        # Determine candidate pool
        if anchor_movie_id:
            candidates = set(content_scores.keys())
        elif pref_scores:
            candidates = set(pref_scores.keys())
        else:
            candidates = set(self.content_ids.tolist())

        # Apply genre filter if provided
        if filters.get("genres"):
            session = SessionLocal()
            try:
                from src.models.movie import MovieGenre
                from src.models import Genre
                wanted_genres = [g.lower() for g in filters["genres"]]
                genre_movie_ids = set()
                all_genres = session.query(Genre).all()
                for g in all_genres:
                    if g.name.lower() in wanted_genres:
                        ids = {
                            row.movie_id for row in
                            session.query(MovieGenre).filter_by(genre_id=g.id).all()
                        }
                        genre_movie_ids |= ids
                candidates &= genre_movie_ids
            finally:
                session.close()

        # Score and blend
        results = []
        for mid in candidates:
            if mid in exclude:
                continue

            c_score  = content_scores.get(mid, 0.0)
            cf_score = collab_scores.get(mid, 0.0)
            p_score  = pref_scores.get(mid, 0.0)

            if cf_score > 0 and c_score > 0:
                # Both models have an opinion
                final = (COLLAB_WEIGHT * cf_score) + (CONTENT_WEIGHT * c_score)
                source = "hybrid"
            elif cf_score > 0:
                final  = cf_score
                source = "collaborative"
            elif c_score > 0:
                # Blend content with preference signal if available
                final  = c_score * (1 + 0.1 * p_score)
                source = "content"
            else:
                final  = p_score
                source = "preference"

            results.append({
                "movie_id": mid,
                "score":    final,
                "source":   source,
                "pref_boost" : p_score
            })

        # Sort and return top-n
        # Sort by score descending, then by raw preference score as tiebreaker
        results.sort(key=lambda x: (x["score"], x.get("pref_boost", 0.0)), reverse=True)
        return results[:n]