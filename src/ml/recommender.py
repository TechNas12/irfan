import numpy as np
import joblib
from pathlib import Path

from src.ml.catalog import CatalogIndex
from src.utils.logger import log

from config.settings import BASELINE_ARTIFACTS_DIR as ARTIFACTS_DIR

# Share of the final score given to collaborative similarity when the query
# (anchor movie or user) has ALS data. Tuned with run_evaluate.py's grid:
# 0.4 keeps franchise recall at content-only level while doubling item-to-item
# hit rate; 0.6+ collapses catalog coverage onto the few MovieLens-covered films.
COLLAB_WEIGHT  = 0.4
CONTENT_WEIGHT = 1 - COLLAB_WEIGHT

QUALITY_PRIOR_PCT = 75   # prior strength m = this percentile of the candidates' vote counts
QUALITY_MIN_PRIOR = 10   # ...but never fewer than this many votes
PREF_WEIGHT    = 0.05   # quality nudge on top of similarity when filters are set
PEOPLE_BOOST   = 0.15   # per favourite actor/director in the movie (unit scale)
GENRE_BOOST    = 0.10   # per preferred genre of the movie (unit scale)
NEUTRAL_RATING = 5.5    # app ratings are 1-10; below this a watched movie pushes the profile away

# "Probably dubbed" heuristic for the personalised feed
DUBBED_SOURCE_LANGS    = {"en", "hi", "ja", "ko", "te", "ta"}
DUBBED_MIN_POPULARITY  = 15.0


class HybridRecommender:
    """
    Content similarity (weighted feature matrix, cosine) blended with
    collaborative similarity (ALS movie embeddings, cosine).

    All scoring is vectorised over the rows of the content matrix; movie
    metadata comes from an in-memory CatalogIndex loaded once.
    """

    def __init__(self, artifacts: dict = None, collab_weight: float = None,
                 catalog: CatalogIndex = None, artifacts_dir: Path = None):
        """
        artifacts : optional in-memory artifacts (used by the evaluator), keys
                    content_matrix, content_ids, collab_model, collab_ids.
                    collab_model may be None to run content-only.
                    Omitted -> loaded from artifacts_dir.
        artifacts_dir : folder with the .pkl files; default: the active model
                    version in the registry (falls back to data/ml_artifacts).
        collab_weight : default COLLAB_WEIGHT.
        catalog   : optional pre-loaded CatalogIndex (shared between instances).
        """
        self.collab_weight = COLLAB_WEIGHT if collab_weight is None else collab_weight
        self.artifacts_dir = None
        if artifacts is None:
            if artifacts_dir is None:
                from src.ml import registry
                artifacts_dir = registry.active_dir()
            artifacts_dir = Path(artifacts_dir)
            self.artifacts_dir = artifacts_dir
            log(f"📦 Loading recommendation artifacts from {artifacts_dir}...")
            artifacts = {
                "content_matrix": joblib.load(artifacts_dir / "content_matrix.pkl"),
                "content_ids":    joblib.load(artifacts_dir / "content_movie_ids.pkl"),
                "collab_model":   joblib.load(artifacts_dir / "als_model.pkl"),
                "collab_ids":     joblib.load(artifacts_dir / "collab_movie_ids.pkl"),
            }

        # ── Content ──────────────────────────────────────────────────
        self.content_matrix = artifacts["content_matrix"].tocsr()
        self.content_ids    = np.array([int(m) for m in artifacts["content_ids"]])
        self.content_id_map = {int(m): i for i, m in enumerate(self.content_ids)}
        n_rows = len(self.content_ids)

        # ── Collaborative (ALS "user" side = movie embeddings, because the
        #    interaction matrix is movies x users) ─────────────────────
        self.collab_model = artifacts.get("collab_model")
        if self.collab_model is not None:
            self.collab_ids     = [int(m) for m in artifacts["collab_ids"]]
            self.collab_factors = np.asarray(self.collab_model.user_factors, dtype=np.float64)
        else:
            self.collab_ids     = []
            self.collab_factors = np.zeros((0, 1))
        self.collab_id_map = {m: i for i, m in enumerate(self.collab_ids)}

        norms = np.linalg.norm(self.collab_factors, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        self._collab_unit = self.collab_factors / norms
        # content row -> collab row (or -1)
        self._row_to_collab = np.array(
            [self.collab_id_map.get(int(m), -1) for m in self.content_ids], dtype=np.int64
        )
        self._has_collab = self._row_to_collab >= 0

        # ── Metadata aligned with content rows ───────────────────────
        self.catalog = catalog or CatalogIndex.load()
        cat = self.catalog
        self._lang  = np.array([cat.language.get(m) or "" for m in self.content_ids], dtype=object)
        self._year  = np.array([cat.release_year.get(m) or 0 for m in self.content_ids], dtype=np.int64)
        self._pop   = np.array([cat.popularity.get(m, 0.0) for m in self.content_ids])
        self._vote  = np.array([cat.vote_average.get(m, 0.0) for m in self.content_ids])
        self._votes = np.array([cat.vote_count.get(m, 0) for m in self.content_ids], dtype=np.float64)
        self._all   = np.ones(n_rows, dtype=bool)

        log(f"   Content model      : {self.content_matrix.shape}")
        log(f"   Collab model       : {self.collab_factors.shape}")
        log("✅ Recommender ready")

    # ── Helpers ──────────────────────────────────────────────────────
    def _mask_for_ids(self, ids) -> np.ndarray:
        mask = np.zeros(len(self.content_ids), dtype=bool)
        rows = [self.content_id_map[m] for m in ids if m in self.content_id_map]
        mask[rows] = True
        return mask

    @staticmethod
    def _scale_to_unit(scores: np.ndarray, candidates: np.ndarray) -> np.ndarray:
        """
        Clips negatives and divides by the max over the candidate rows, so
        content cosines (~0.5-0.7) and ALS cosines (~0.1-0.2) become comparable.
        """
        s = np.clip(scores, 0.0, None)
        top = s[candidates].max() if candidates.any() else 0.0
        return s / top if top > 0 else s

    def _filter_mask(self, filters: dict) -> np.ndarray:
        mask = self._all.copy()
        langs = filters.get("languages") or ([filters["language"]] if filters.get("language") else [])
        if langs:
            mask &= np.isin(self._lang, list(langs))
        if filters.get("year_from"):
            mask &= self._year >= int(filters["year_from"])
        if filters.get("year_to"):
            mask &= (self._year > 0) & (self._year <= int(filters["year_to"]))
        if filters.get("genres"):
            ids = set()
            for g in filters["genres"]:
                ids |= self.catalog.genre_movies.get(g.lower(), set())
            mask &= self._mask_for_ids(ids)
        return mask

    def _quality(self, candidates: np.ndarray) -> np.ndarray:
        """
        Weighted rating (IMDb-style Bayesian average), 0-1 over the candidates:
            WR = v/(v+m) * R + m/(v+m) * C
        v = TMDB vote count, R = vote average, C = mean vote average of the
        candidates, m = QUALITY_PRIOR_PCT-th percentile of the candidates'
        vote counts (at least QUALITY_MIN_PRIOR). A 10/10 film with 2 votes is
        pulled to the mean; an 8.5 with 4,000 votes keeps its score. Using the
        candidates' own percentile keeps small pools (one language, one decade)
        on their own scale. Movies without a vote count (v = 0) get C.
        """
        q = np.zeros(len(self.content_ids))
        if not candidates.any():
            return q
        v = self._votes
        C = self._vote[candidates].mean()
        m = max(float(np.percentile(v[candidates], QUALITY_PRIOR_PCT)), QUALITY_MIN_PRIOR)
        q = (v / (v + m)) * self._vote + (m / (v + m)) * C
        top = q[candidates].max()
        return q / top if top > 0 else q

    def _content_vector_scores(self, anchor_row: int) -> np.ndarray:
        return (self.content_matrix @ self.content_matrix[anchor_row].T).toarray().ravel()

    def _collab_scores_for(self, unit_vec: np.ndarray) -> np.ndarray:
        """Cosine to every content row; 0 for movies without ALS data."""
        out = np.zeros(len(self.content_ids))
        if unit_vec is None or not self._has_collab.any():
            return out
        norm = np.linalg.norm(unit_vec)
        if norm == 0:
            return out
        sims = self._collab_unit @ (unit_vec / norm)
        out[self._has_collab] = sims[self._row_to_collab[self._has_collab]]
        return out

    def _top_n(self, final, candidates, n, source, extra=None):
        idx = np.flatnonzero(candidates)
        if idx.size == 0:
            return []
        order = idx[np.argsort(-final[idx], kind="stable")][:n]
        return [
            {"movie_id": int(self.content_ids[i]), "score": float(final[i]),
             "source": source(i), "pref_boost": float(extra[i]) if extra is not None else 0.0}
            for i in order
        ]

    # ── Similar movies / discover ────────────────────────────────────
    def recommend(
        self,
        anchor_movie_id: int  = None,
        filters:         dict = None,
        n:               int  = 10,
        exclude_ids:     list = None,
    ) -> list:
        """
        Returns top-n recommendations as list of dicts:
        [{"movie_id": int, "score": float, "source": str, "pref_boost": float}, ...]

        anchor_movie_id : TMDB ID of a seed movie (optional)
        filters         : languages|language, year_from, year_to, genres.
                          Hard constraints in both modes.
        n               : number of results
        exclude_ids     : movie IDs to exclude (the anchor is always excluded)
        """
        filters = filters or {}
        exclude = set(exclude_ids or [])
        if anchor_movie_id:
            exclude.add(anchor_movie_id)

        candidates = self._filter_mask(filters) & ~self._mask_for_ids(exclude)

        # Discover: no anchor -> best quality among the filtered movies
        if not anchor_movie_id:
            quality = self._quality(candidates)
            results = self._top_n(quality, candidates, n, lambda i: "preference", quality)
            if not results and filters:
                # Nothing matches: return unfiltered picks, labelled so callers can tell
                results = self.recommend(filters=None, n=n, exclude_ids=exclude_ids)
                for r in results:
                    r["source"] = "fallback_unfiltered"
            return results

        if anchor_movie_id not in self.content_id_map:
            return []

        content = self._scale_to_unit(
            self._content_vector_scores(self.content_id_map[anchor_movie_id]), candidates)

        if anchor_movie_id in self.collab_id_map:
            collab = self._scale_to_unit(
                self._collab_scores_for(self._collab_unit[self.collab_id_map[anchor_movie_id]]),
                candidates)
            # One formula for every movie: missing collab data counts as no evidence (0)
            final = (1 - self.collab_weight) * content + self.collab_weight * collab
        else:
            collab = np.zeros_like(content)
            final = content.copy()

        pref = np.zeros_like(final)
        if filters:
            pref = self._quality(candidates)
            final = final + PREF_WEIGHT * pref

        def source(i):
            c, cf = content[i] > 0, collab[i] > 0
            return "hybrid" if c and cf else "collaborative" if cf else "content" if c else "preference"

        return self._top_n(final, candidates, n, source, pref)

    # ── User personalised recommendation ─────────────────────────────
    def recommend_for_user(
        self,
        watched_movies_with_ratings: list,
        filters: dict,
        favourite_people_ids: list,
        n: int = 10,
    ) -> list:
        """
        watched_movies_with_ratings : [{"movie_id", "rating" (1-10)}, ...]
        filters : native_languages, dubbed_languages, genres
        """
        filters = filters or {}
        watched = {int(w["movie_id"]): float(w["rating"]) for w in watched_movies_with_ratings}

        # 1. Candidates: language preference (native, or probably dubbed)
        native = set(filters.get("native_languages") or [])
        dubbed = set(filters.get("dubbed_languages") or [])
        if native or dubbed:
            lang_ok = np.isin(self._lang, list(native)) if native else np.zeros(len(self._lang), bool)
            if dubbed:
                lang_ok |= (
                    np.isin(self._lang, list(DUBBED_SOURCE_LANGS))
                    & (self._pop > DUBBED_MIN_POPULARITY)
                )
        else:
            lang_ok = self._all.copy()
        candidates = lang_ok & ~self._mask_for_ids(watched)

        # 2. Signed taste profile: 10/10 pulls towards a movie, 1/10 pushes away
        profile = np.zeros(self.content_matrix.shape[1])
        collab_vec = np.zeros(self._collab_unit.shape[1])
        has_likes = has_collab = False
        for mid, rating in watched.items():
            w = (rating - NEUTRAL_RATING) / (10.0 - NEUTRAL_RATING)
            if w == 0:
                continue
            has_likes |= w > 0
            if mid in self.content_id_map:
                profile += w * self.content_matrix[self.content_id_map[mid]].toarray().ravel()
            if mid in self.collab_id_map:
                collab_vec += w * self._collab_unit[self.collab_id_map[mid]]
                has_collab |= w > 0

        if has_likes:
            content = self._scale_to_unit(self.content_matrix @ profile, candidates)
            if has_collab:
                collab = self._scale_to_unit(self._collab_scores_for(collab_vec), candidates)
                final = (1 - self.collab_weight) * content + self.collab_weight * collab
            else:
                final = content
        else:
            # Cold start: quality baseline so new users still get a feed
            final = 0.5 * self._quality(candidates)

        # 3. Explicit preferences: favourite people and genres
        boosts = np.zeros_like(final)
        for pid in favourite_people_ids or []:
            for mid in self.catalog.person_movies.get(pid, ()):
                if mid in self.content_id_map:
                    boosts[self.content_id_map[mid]] += PEOPLE_BOOST
        for g in filters.get("genres") or []:
            for mid in self.catalog.genre_movies.get(g.lower(), ()):
                if mid in self.content_id_map:
                    boosts[self.content_id_map[mid]] += GENRE_BOOST
        final = final + boosts

        candidates &= final > 0
        return self._top_n(final, candidates, n, lambda i: "personalised", final)
