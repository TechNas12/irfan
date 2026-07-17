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
        
        # Always compute preference scores if filters exist, OR if it's the discover phase (no anchor)
        if filters or not anchor_movie_id:
            pref_scores = self._preference_scores(filters or {})
        else:
            pref_scores = {}

        # Determine candidate pool
        if anchor_movie_id:
            candidates = set(content_scores.keys())
        else:
            candidates = set(pref_scores.keys())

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
        top_n = results[:n]

        # FALLBACK: if discover phase and zero results, fallback to popular movies without filters
        if not top_n and not anchor_movie_id and filters:
            return self.recommend(anchor_movie_id=None, filters=None, n=n, exclude_ids=exclude_ids)

        return top_n

    # ── User personalised recommendation ────────────────────────────────
    def recommend_for_user(
        self,
        watched_movies_with_ratings: list,
        filters: dict,
        favourite_people_ids: list,
        n: int = 10
    ) -> list:
        # 1. Build weighted user content vector
        user_vector = np.zeros(self.content_matrix.shape[1])
        total_weight = 0.0
        
        exclude = set()
        for wm in watched_movies_with_ratings:
            mid = wm["movie_id"]
            rating = wm["rating"]  # 1.0 to 10.0
            exclude.add(mid)
            if mid in self.content_id_map:
                idx = self.content_id_map[mid]
                # weighting: (rating/10)^2 so 9-10 have much higher impact than 3-4
                weight = (rating / 10.0) ** 2
                user_vector += self.content_matrix[idx].toarray().flatten() * weight
                total_weight += weight
                
        if total_weight > 0:
            user_vector = user_vector / total_weight
            
        # 2. Get similarity scores across all movies based on this user vector
        if total_weight > 0:
            scores = (self.content_matrix @ user_vector.reshape(-1, 1)).flatten()
            content_scores = {
                int(self.content_ids[i]): float(scores[i])
                for i in range(len(self.content_ids))
            }
        else:
            content_scores = {}
            
        # 3. Determine candidates using language filters
        native_langs = set(filters.get("native_languages", []))
        dubbed_langs = set(filters.get("dubbed_languages", []))
        pref_genres = [g.lower() for g in filters.get("genres", [])]
        
        session = SessionLocal()
        try:
            query = session.query(Movie)
            all_movies = query.all()
            
            candidates = set()
            people_boosts = {}
            genre_boosts = {}
            
            # Find movies associated with favourite people
            if favourite_people_ids:
                from src.models.movie import MovieCast, MovieDirector
                cast_movies = session.query(MovieCast.movie_id).filter(MovieCast.person_id.in_(favourite_people_ids)).all()
                dir_movies = session.query(MovieDirector.movie_id).filter(MovieDirector.person_id.in_(favourite_people_ids)).all()
                for (mid,) in cast_movies + dir_movies:
                    people_boosts[mid] = people_boosts.get(mid, 0) + 0.15 # boost factor
                    
            if pref_genres:
                from src.models import Genre
                from src.models.movie import MovieGenre
                genre_objs = session.query(Genre).all()
                matching_genre_ids = [g.id for g in genre_objs if g.name.lower() in pref_genres]
                if matching_genre_ids:
                    gm_rows = session.query(MovieGenre.movie_id).filter(MovieGenre.genre_id.in_(matching_genre_ids)).all()
                    for (mid,) in gm_rows:
                        genre_boosts[mid] = genre_boosts.get(mid, 0) + 0.1 # boost factor
            
            for m in all_movies:
                if m.id in exclude:
                    continue
                    
                is_native = (m.original_language in native_langs)
                is_dubbed = False
                if dubbed_langs and m.original_language not in native_langs:
                    # heuristic: popular movies (>15 popularity) from major industries are likely dubbed
                    if m.popularity > 15.0 and m.original_language in ['en', 'hi', 'ja', 'ko', 'te', 'ta']:
                        is_dubbed = True
                
                # If no languages specified at all, allow all. Otherwise strictly filter.
                if not native_langs and not dubbed_langs:
                    candidates.add(m.id)
                elif is_native or is_dubbed:
                    candidates.add(m.id)
                    
            # 4. Final scoring
            results = []
            for mid in candidates:
                c_score = content_scores.get(mid, 0.0)
                
                # If no watched movies, rely on people/genre boosts + popularity
                if total_weight == 0:
                    pop_score = 0.0
                else:
                    pop_score = c_score
                    
                final_score = pop_score
                
                if mid in people_boosts:
                    final_score += people_boosts[mid]
                if mid in genre_boosts:
                    final_score += genre_boosts[mid]
                    
                if final_score > 0:
                    results.append({
                        "movie_id": mid,
                        "score": final_score,
                        "source": "personalised",
                        "pref_boost": final_score
                    })
                    
        finally:
            session.close()
            
        results.sort(key=lambda x: x["score"], reverse=True)
        return results[:n]