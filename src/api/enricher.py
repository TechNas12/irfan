from typing import List, Dict, Any
from src.models import SessionLocal, Movie
from src.api.schemas import MovieCard, MovieDetail

def enrich_movie_cards(raw_results: List[Dict[str, Any]]) -> List[MovieCard]:
    if not raw_results:
        return []
        
    movie_ids = [r["movie_id"] for r in raw_results]
    
    session = SessionLocal()
    try:
        movies = session.query(Movie).filter(Movie.id.in_(movie_ids)).all()
        movie_map = {m.id: m for m in movies}
        
        cards = []
        for r in raw_results:
            mid = r["movie_id"]
            m = movie_map.get(mid)
            if not m:
                continue
                
            year = m.release_date[:4] if m.release_date else "Unknown"
            genres = [g.name for g in m.genres] if m.genres else []
            keywords = [k.name for k in m.keywords] if m.keywords else []
            
            card = MovieCard(
                movie_id=mid,
                title=m.title,
                year=year,
                vote_average=m.vote_average,
                overview=m.overview or "",
                genres=genres,
                keywords=keywords,
                score=r.get("score"),
                source=r.get("source"),
                poster_path=m.poster_path,
                original_language=m.original_language
            )
            cards.append(card)
            
        return cards
    finally:
        session.close()

def get_movie_detail(movie_id: int) -> MovieDetail:
    session = SessionLocal()
    try:
        m = session.query(Movie).filter(Movie.id == movie_id).first()
        if not m:
            return None
            
        year = m.release_date[:4] if m.release_date else "Unknown"
        genres = [g.name for g in m.genres] if m.genres else []
        directors = [d.name for d in m.directors] if m.directors else []
        cast = [c.name for c in m.cast] if m.cast else []
        keywords = [k.name for k in m.keywords] if m.keywords else []
        
        director_name = directors[0] if directors else "Unknown"
        
        detail = MovieDetail(
            movie_id=m.id,
            title=m.title,
            year=year,
            vote_average=m.vote_average,
            overview=m.overview or "",
            genres=genres,
            runtime=m.runtime or 0,
            original_language=m.original_language or "en",
            director=director_name,
            cast=cast[:10],
            keywords=keywords,
            similar_movies=[],
            poster_path=m.poster_path
        )
        return detail
    finally:
        session.close()
