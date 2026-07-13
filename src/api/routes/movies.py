from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import func
import os
from datetime import datetime
from config.settings import DATA_DIR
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
        db_path = DATA_DIR / "movies.db"
        db_size_bytes = os.path.getsize(db_path) if db_path.exists() else 0
        db_mtime = os.path.getmtime(db_path) if db_path.exists() else 0
        
        db_size_mb = round(db_size_bytes / (1024 * 1024), 2)
        db_last_modified = datetime.fromtimestamp(db_mtime).isoformat()

        # Model Info (from live instance)
        recommender = getattr(request.app.state, "recommender", None)
        
        content_shape = recommender.content_matrix.shape if recommender else (0, 0)
        collab_shape = recommender.collab_factors.shape if recommender else (0, 0)

        model_info = {
            "content_shape": content_shape,
            "collab_shape": collab_shape,
            "weights": {
                "director": 4.0,
                "genre": 3.0,
                "cast": 3.0,
                "text": 2.0,
                "language": 2.0,
                "keywords": 1.5,
                "numerical": 1.0
            },
            "als_hyperparameters": {
                "factors": 50,
                "iterations": 20,
                "regularization": 0.1
            },
            "hybrid_blend": {
                "collaborative": 0.6,
                "content": 0.4
            },
            "sentence_model": "all-MiniLM-L6-v2"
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
