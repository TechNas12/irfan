import json
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from src.api.auth import get_db, get_current_user
from sqlalchemy import func
from src.models import User, Movie, Person, UserPreference, UserWatchedMovie, UserFavouritePerson, SessionLocal, MovieDirector, MovieCast
from src.api.schemas import PreferenceUpdate, PreferenceResponse, WatchedMovieResponse, PersonResponse, PersonSearchResult, LanguageStat
from src.api import tmdb_live

# an actor counts for a film when billed in its first six names (extras would crowd out the leads)
LEAD_BILLING = 6
MAX_PHOTO_LOOKUPS = 24
FILM_SCORE_CAP = 6.0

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
            pr = PersonResponse(id=p.id, name=p.name, profile_path=p.profile_path or None)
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

def _parse_languages(languages: str) -> List[str]:
    return [l.strip() for l in (languages or "").split(",") if l.strip()]


def _ranked_people(db: Session, role: str, q: str = "", languages: List[str] = (), n: int = 12):
    """People who directed (or starred in) catalogue films, ranked by how popular those films are."""
    if role == "director":
        link, link_movie, link_person = MovieDirector, MovieDirector.movie_id, MovieDirector.person_id
        extra = []
    else:
        link, link_movie, link_person = MovieCast, MovieCast.movie_id, MovieCast.person_id
        extra = [MovieCast.cast_order < LEAD_BILLING]

    # each film's popularity counts up to a cap, so one viral release does not carry its whole cast
    score = func.sum(func.min(Movie.popularity, FILM_SCORE_CAP))
    query = (
        db.query(Person, func.count(func.distinct(Movie.id)).label("films"), score.label("score"))
        .join(link, link_person == Person.id)
        .join(Movie, Movie.id == link_movie)
        .filter(*extra)
    )
    if q:
        query = query.filter(Person.name.ilike(f"%{q}%"))
    if languages:
        query = query.filter(Movie.original_language.in_(languages))
    rows = query.group_by(Person.id).order_by(score.desc()).limit(n).all()

    results = []
    for person, films, _pop in rows:
        top = (
            db.query(Movie.title)
            .join(link, link_movie == Movie.id)
            .filter(link_person == person.id, *extra)
            .order_by(Movie.popularity.desc())
            .first()
        )
        results.append((person, films, top[0] if top else None))
    return results


def _fill_photos(db: Session, people: List[Person], role: str) -> None:
    """Look up photos for people never looked up before, once, and store them."""
    missing = [p for p in people if p.profile_path is None][:MAX_PHOTO_LOOKUPS]
    if not missing:
        return
    found = tmdb_live.person_photos([p.name for p in missing], role)
    if not found:
        return
    for p in missing:
        if p.name in found:
            p.profile_path = found[p.name]
    db.commit()


def _to_results(db: Session, rows, role: str) -> List[PersonSearchResult]:
    _fill_photos(db, [r[0] for r in rows], role)
    return [
        PersonSearchResult(id=p.id, name=p.name, profile_path=p.profile_path or None, film_count=films, known_for=known)
        for p, films, known in rows
    ]


@router.get("/people/search", response_model=List[PersonSearchResult])
def search_people(q: str, role: str = Query(..., description="director or actor"), n: int = 10, db: Session = Depends(get_db)):
    if role not in ("director", "actor"):
        raise HTTPException(status_code=400, detail="role must be director or actor")
    return _to_results(db, _ranked_people(db, role, q=q.strip(), n=n), role)


@router.get("/people/popular", response_model=List[PersonSearchResult])
def popular_people(role: str = Query(..., description="director or actor"), languages: str = "", n: int = 12, db: Session = Depends(get_db)):
    """The starter grid: the directors or actors behind the catalogue's most popular films."""
    if role not in ("director", "actor"):
        raise HTTPException(status_code=400, detail="role must be director or actor")
    return _to_results(db, _ranked_people(db, role, languages=_parse_languages(languages), n=min(n, 24)), role)


@router.get("/languages", response_model=List[str])
def list_languages(db: Session = Depends(get_db)):
    languages = db.query(Movie.original_language, func.count(Movie.id)).group_by(Movie.original_language).order_by(func.count(Movie.id).desc()).all()
    return [lang for lang, count in languages if lang]


@router.get("/languages/stats", response_model=List[LanguageStat])
def language_stats(db: Session = Depends(get_db)):
    """Every catalogue language with its film count, most films first."""
    rows = db.query(Movie.original_language, func.count(Movie.id)).group_by(Movie.original_language).order_by(func.count(Movie.id).desc()).all()
    return [LanguageStat(code=lang, count=count) for lang, count in rows if lang]
