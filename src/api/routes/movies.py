from fastapi import APIRouter, HTTPException, Request
from src.api.schemas import MovieDetail, MovieCard
from src.api.enricher import get_movie_detail, enrich_movie_cards
from src.models import SessionLocal, Movie, Genre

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
