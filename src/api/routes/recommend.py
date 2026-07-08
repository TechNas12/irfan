import time
from fastapi import APIRouter, HTTPException, Request
from src.api.schemas import RecommendRequest, RecommendResponse
from src.api.enricher import enrich_movie_cards
from src.models import SessionLocal, Movie

router = APIRouter()

@router.post("/recommend", response_model=RecommendResponse)
def recommend(req: RecommendRequest, request: Request):
    start_time = time.time()
    recommender = request.app.state.recommender
    
    anchor_id = req.anchor_movie_id
    anchor_title = req.anchor_movie_title
    
    # Resolve title if ID not provided
    if not anchor_id and req.anchor_movie_title:
        session = SessionLocal()
        try:
            # Simple substring matching
            title_query = f"%{req.anchor_movie_title}%"
            m = session.query(Movie).filter(Movie.title.ilike(title_query)).order_by(Movie.popularity.desc()).first()
            if m:
                anchor_id = m.id
                anchor_title = m.title # update with exact title
            else:
                raise HTTPException(status_code=404, detail=f"Movie title '{req.anchor_movie_title}' not found.")
        finally:
            session.close()
            
    # Run recommender
    try:
        raw_results = recommender.recommend(
            anchor_movie_id=anchor_id,
            filters=req.filters,
            n=req.n
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
        
    # Enrich
    movie_cards = enrich_movie_cards(raw_results)
    
    query_time_ms = round((time.time() - start_time) * 1000, 2)
    
    return RecommendResponse(
        results=movie_cards,
        query_time_ms=query_time_ms,
        anchor_movie=anchor_title
    )
