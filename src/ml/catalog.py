"""
In-memory snapshot of the movie metadata the recommender and the evaluator
need (language, popularity, rating, genres, people, collection).

Loaded once instead of querying every Movie row per request.
"""
from dataclasses import dataclass, field

from src.models import SessionLocal, Movie, Genre, ensure_columns
from src.models.movie import MovieGenre, MovieCast, MovieDirector


@dataclass
class CatalogIndex:
    ids:           list                                  # every movie id
    language:      dict = field(default_factory=dict)    # id -> original_language
    popularity:    dict = field(default_factory=dict)    # id -> TMDB popularity
    vote_average:  dict = field(default_factory=dict)    # id -> 0-10
    vote_count:    dict = field(default_factory=dict)    # id -> TMDB votes (0 if unknown)
    release_year:  dict = field(default_factory=dict)    # id -> int | None
    collection:    dict = field(default_factory=dict)    # id -> collection_id (only if set)
    genres:        dict = field(default_factory=dict)    # id -> set(lowercase genre names)
    genre_movies:  dict = field(default_factory=dict)    # lowercase genre -> set(ids)
    person_movies: dict = field(default_factory=dict)    # person_id -> set(ids), cast + directors

    @classmethod
    def load(cls):
        ensure_columns()
        session = SessionLocal()
        try:
            cat = cls(ids=[])
            rows = session.query(
                Movie.id, Movie.original_language, Movie.popularity,
                Movie.vote_average, Movie.vote_count, Movie.release_date, Movie.collection_id,
            ).all()
            for mid, lang, pop, va, vc, rd, coll in rows:
                cat.ids.append(mid)
                cat.language[mid]     = lang
                cat.popularity[mid]   = float(pop or 0.0)
                cat.vote_average[mid] = float(va or 0.0)
                cat.vote_count[mid]   = int(vc or 0)
                year = None
                if rd and len(rd) >= 4 and rd[:4].isdigit():
                    year = int(rd[:4])
                cat.release_year[mid] = year
                if coll is not None:
                    cat.collection[mid] = coll

            for mid, gname in (
                session.query(MovieGenre.movie_id, Genre.name)
                .join(Genre, Genre.id == MovieGenre.genre_id).all()
            ):
                g = gname.lower()
                cat.genres.setdefault(mid, set()).add(g)
                cat.genre_movies.setdefault(g, set()).add(mid)

            for model in (MovieCast, MovieDirector):
                for mid, pid in session.query(model.movie_id, model.person_id).all():
                    cat.person_movies.setdefault(pid, set()).add(mid)
            return cat
        finally:
            session.close()
