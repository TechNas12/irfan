from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import func
import os
from datetime import datetime
from config.settings import DB_PATH
from src.api.schemas import MovieDetail, MovieCard
from src.api.enricher import get_movie_detail, enrich_movie_cards
from src.models import SessionLocal, Movie, Genre, Keyword, Person, Country, Collection, User, Rating

router = APIRouter()

@router.get("/movie/{movie_id}", response_model=MovieDetail)
def get_movie(movie_id: int, request: Request):
    detail = get_movie_detail(movie_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Movie not found")
        
    try:
        # Get similar movies
        recommender = request.app.state.recommender
        raw_similar = recommender.recommend(anchor_movie_id=movie_id, n=5)
        detail.similar_movies = enrich_movie_cards(raw_similar)
    except Exception as e:
        print(f"Error fetching similar movies: {e}")
        pass # If recommender fails, just return empty similar movies
        
    return detail

@router.get("/search")
def search_movies(query: str, n: int = 10):
    session = SessionLocal()
    try:
        title_query = f"%{query}%"
        movies = session.query(Movie).filter(
            Movie.title.ilike(title_query)
        ).order_by(Movie.vote_average.desc()).limit(n).all()
        
        cards = []
        for m in movies:
            year = m.release_date[:4] if m.release_date else "Unknown"
            genres = [g.name for g in m.genres] if m.genres else []
            cards.append(
                MovieCard(
                    movie_id=m.id,
                    title=m.title,
                    year=year,
                    vote_average=m.vote_average,
                    overview=m.overview or "",
                    genres=genres,
                    poster_path=m.poster_path
                )
            )
        return {"results": cards}
    finally:
        session.close()

@router.get("/genres")
def list_genres():
    session = SessionLocal()
    try:
        genres = session.query(Genre).order_by(Genre.name).all()
        return [{"id": g.id, "name": g.name} for g in genres]
    finally:
        session.close()

@router.get("/db/stats")
def get_db_stats(request: Request):
    session = SessionLocal()
    try:
        # Counts
        movie_count = session.query(Movie).count()
        genre_count = session.query(Genre).count()
        keyword_count = session.query(Keyword).count()
        person_count = session.query(Person).count()
        country_count = session.query(Country).count()
        collection_count = session.query(Collection).count()
        user_count = session.query(User).count()

        # Timeline
        newest_movie = session.query(func.max(Movie.release_date)).scalar()
        oldest_movie = session.query(func.min(Movie.release_date)).scalar()

        # Languages (Top 10)
        top_languages_query = session.query(
            Movie.original_language, func.count(Movie.id)
        ).group_by(Movie.original_language).order_by(func.count(Movie.id).desc()).limit(10).all()
        
        top_languages = [{"language": lang, "count": count} for lang, count in top_languages_query if lang]

        # File metadata
        db_path = DB_PATH
        db_size_bytes = os.path.getsize(db_path) if db_path.exists() else 0
        db_mtime = os.path.getmtime(db_path) if db_path.exists() else 0
        
        db_size_mb = round(db_size_bytes / (1024 * 1024), 2)
        db_last_modified = datetime.fromtimestamp(db_mtime).isoformat()

        # Model Info (from live instance)
        recommender = getattr(request.app.state, "recommender", None)
        
        content_shape = recommender.content_matrix.shape if recommender else (0, 0)
        collab_shape = recommender.collab_factors.shape if recommender else (0, 0)

        from src.ml import registry
        params = registry.active_params()
        collab_w = recommender.collab_weight if recommender else params["collab_weight"]
        model_info = {
            "version": getattr(request.app.state, "model_version", None),
            "content_shape": content_shape,
            "collab_shape": collab_shape,
            "weights": dict(sorted(params["weights"].items(), key=lambda kv: -kv[1])),
            "als_hyperparameters": params["als"],
            "hybrid_blend": {
                "collaborative": round(collab_w, 3),
                "content": round(1 - collab_w, 3),
            },
            "sentence_model": params.get("sentence_model", "all-MiniLM-L6-v2"),
        }

        return {
            "counts": {
                "movies": movie_count,
                "genres": genre_count,
                "keywords": keyword_count,
                "people": person_count,
                "countries": country_count,
                "collections": collection_count,
                "users": user_count
            },
            "timeline": {
                "newest_movie": newest_movie,
                "oldest_movie": oldest_movie,
                "db_size_mb": db_size_mb,
                "db_last_modified": db_last_modified
            },
            "top_languages": top_languages,
            "model_info": model_info
        }
    finally:
        session.close()


# ---------------------------------------------------------------- Taste Builder starter grids
from datetime import date, timedelta
from src.api import tmdb_live

POPULAR_WINDOWS = ("week", "month", "all")


def _card(m: Movie) -> MovieCard:
    return MovieCard(
        movie_id=m.id,
        title=m.title,
        year=m.release_date[:4] if m.release_date else "Unknown",
        vote_average=m.vote_average or 0,
        overview=m.overview or "",
        genres=[g.name for g in m.genres] if m.genres else [],
        poster_path=m.poster_path,
    )


@router.get("/movies/popular")
def popular_movies(window: str = "week", genre: str = "", languages: str = "", n: int = 12, exclude: str = ""):
    """Popular catalogue films for the Taste Builder.

    window: week  - TMDB's live popularity ranking (refreshed daily), in the catalogue's languages
            month - released in the last 30 days, most popular first
            all   - the best rated, damped so a 10/10 from a handful of votes does not lead
    Filters: one genre name, comma-separated language codes, comma-separated movie ids to leave out.
    When TMDB cannot be reached, week and month fall back to the catalogue's stored popularity.
    """
    if window not in POPULAR_WINDOWS:
        raise HTTPException(status_code=400, detail=f"window must be one of {', '.join(POPULAR_WINDOWS)}")
    n = max(1, min(n, 40))
    langs = [l.strip() for l in languages.split(",") if l.strip()]
    excluded = {int(x) for x in exclude.split(",") if x.strip().isdigit()}

    session = SessionLocal()
    try:
        base = session.query(Movie).filter(Movie.poster_path.isnot(None), Movie.poster_path != "")
        if genre:
            base = base.filter(Movie.genres.any(Genre.name == genre))
        if langs:
            base = base.filter(Movie.original_language.in_(langs))
        if excluded:
            base = base.filter(~Movie.id.in_(excluded))

        today = date.today()
        month_start = (today - timedelta(days=30)).isoformat()
        picked: list = []
        source = "catalogue"

        if window in ("week", "month"):
            catalogue_langs = langs or [
                l for (l,) in session.query(Movie.original_language).distinct().all() if l
            ]
            ids = tmdb_live.popular_ids(window, catalogue_langs, pages=5 if genre else 3)
            if ids:
                rank = {mid: i for i, mid in enumerate(ids)}
                rows = base.filter(Movie.id.in_(ids)).all()
                picked = sorted(rows, key=lambda m: rank[m.id])[:n]
                source = "tmdb"

        if len(picked) < n:
            have = [m.id for m in picked]
            rest = base.filter(~Movie.id.in_(have)) if have else base
            if window == "month":
                rest = rest.filter(Movie.release_date >= month_start, Movie.release_date <= today.isoformat())
                rest = rest.order_by(Movie.popularity.desc())
            elif window == "all":
                damped = Movie.vote_average * Movie.popularity / (Movie.popularity + 2.0)
                rest = rest.order_by(damped.desc())
            else:
                rest = rest.order_by(Movie.popularity.desc())
            picked += rest.limit(n - len(picked)).all()

        return {"results": [_card(m) for m in picked], "window": window, "source": source}
    finally:
        session.close()
