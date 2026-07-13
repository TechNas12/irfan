import json
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from src.api.auth import get_db, get_current_user
from src.models import User, Movie, Person, UserPreference, UserWatchedMovie, UserFavouritePerson, SessionLocal
from src.api.schemas import PreferenceUpdate, PreferenceResponse, WatchedMovieResponse, PersonResponse, PersonSearchResult

router = APIRouter(prefix="/preferences", tags=["Preferences"])

@router.get("", response_model=PreferenceResponse)
def get_preferences(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = db.query(UserPreference).filter(UserPreference.user_id == current_user.id).first()
    
    preferred_languages = []
    dubbed_languages = []
    preferred_genres = []
    if pref:
        if pref.preferred_languages:
            preferred_languages = json.loads(pref.preferred_languages)
        if pref.dubbed_languages:
            dubbed_languages = json.loads(pref.dubbed_languages)
        if pref.preferred_genres:
            preferred_genres = json.loads(pref.preferred_genres)

    watched_movies = db.query(UserWatchedMovie).filter(UserWatchedMovie.user_id == current_user.id).all()
    watched_movie_responses = []
    for wm in watched_movies:
        m = wm.movie
        if m:
            year = m.release_date[:4] if m.release_date else "Unknown"
            watched_movie_responses.append(
                WatchedMovieResponse(
                    movie_id=wm.movie_id,
                    title=m.title,
                    year=year,
                    poster_path=m.poster_path,
                    rating=wm.rating
                )
            )
            
    favourite_people = db.query(UserFavouritePerson).filter(UserFavouritePerson.user_id == current_user.id).all()
    favourite_directors = []
    favourite_actors = []
    for fp in favourite_people:
        p = fp.person
        if p:
            pr = PersonResponse(id=p.id, name=p.name)
            if fp.role == "director":
                favourite_directors.append(pr)
            elif fp.role == "actor":
                favourite_actors.append(pr)
                
    return PreferenceResponse(
        preferred_languages=preferred_languages,
        dubbed_languages=dubbed_languages,
        preferred_genres=preferred_genres,
        watched_movies=watched_movie_responses,
        favourite_directors=favourite_directors,
        favourite_actors=favourite_actors
    )

@router.put("", response_model=PreferenceResponse)
def update_preferences(data: PreferenceUpdate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = db.query(UserPreference).filter(UserPreference.user_id == current_user.id).first()
    if not pref:
        pref = UserPreference(user_id=current_user.id)
        db.add(pref)
        
    pref.preferred_languages = json.dumps(data.preferred_languages)
    pref.dubbed_languages = json.dumps(data.dubbed_languages)
    pref.preferred_genres = json.dumps(data.preferred_genres)
    
    db.query(UserWatchedMovie).filter(UserWatchedMovie.user_id == current_user.id).delete()
    for wm in data.watched_movies:
        db.add(UserWatchedMovie(user_id=current_user.id, movie_id=wm.movie_id, rating=wm.rating))
        
    db.query(UserFavouritePerson).filter(UserFavouritePerson.user_id == current_user.id).delete()
    for d_id in data.favourite_directors:
        db.add(UserFavouritePerson(user_id=current_user.id, person_id=d_id, role="director"))
    for a_id in data.favourite_actors:
        db.add(UserFavouritePerson(user_id=current_user.id, person_id=a_id, role="actor"))
        
    db.commit()
    
    return get_preferences(current_user=current_user, db=db)

@router.get("/people/search", response_model=List[PersonSearchResult])
def search_people(q: str, role: str = Query(..., description="director or actor"), n: int = 10, db: Session = Depends(get_db)):
    people = db.query(Person).filter(Person.name.ilike(f"%{q}%")).limit(n).all()
    return [PersonSearchResult(id=p.id, name=p.name) for p in people]

@router.get("/languages", response_model=List[str])
def list_languages(db: Session = Depends(get_db)):
    from sqlalchemy import func
    languages = db.query(Movie.original_language, func.count(Movie.id)).group_by(Movie.original_language).order_by(func.count(Movie.id).desc()).all()
    return [lang for lang, count in languages if lang]
