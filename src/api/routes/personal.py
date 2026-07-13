import time
from fastapi import APIRouter, HTTPException, Request, Depends
from src.api.schemas import RecommendResponse
from src.api.enricher import enrich_movie_cards
from src.models import SessionLocal, User
from src.api.auth import get_current_user
from src.api.routes.preferences import get_preferences

router = APIRouter()

@router.post("/recommend/personal", response_model=RecommendResponse)
def recommend_personal(request: Request, n: int = 10, current_user: User = Depends(get_current_user)):
    start_time = time.time()
    recommender = request.app.state.recommender
    
    session = SessionLocal()
    try:
        prefs = get_preferences(current_user=current_user, db=session)
        
        watched_movies_with_ratings = [{"movie_id": wm.movie_id, "rating": wm.rating} for wm in prefs.watched_movies]
        favourite_people_ids = [p.id for p in prefs.favourite_directors] + [p.id for p in prefs.favourite_actors]
        
        filters = {
            "native_languages": prefs.preferred_languages,
            "dubbed_languages": prefs.dubbed_languages,
            "genres": prefs.preferred_genres
        }
        
        raw_results = recommender.recommend_for_user(
            watched_movies_with_ratings=watched_movies_with_ratings,
            filters=filters,
            favourite_people_ids=favourite_people_ids,
            n=n
        )
        
        movie_cards = enrich_movie_cards(raw_results)
        
        query_time_ms = round((time.time() - start_time) * 1000, 2)
        
        return RecommendResponse(
            results=movie_cards,
            query_time_ms=query_time_ms,
            anchor_movie="Personalised For You"
        )
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        session.close()
