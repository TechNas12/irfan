import pandas as pd
from src.models import SessionLocal, Movie, Genre, Keyword, Person
from src.models.movie import MovieGenre, MovieKeyword, MovieDirector
from src.utils.logger import log
# add this import at the top
from src.models.movie import MovieGenre, MovieKeyword, MovieDirector, MovieCast


def extract_features() -> pd.DataFrame:
    """
    Pulls every movie from the DB and returns a flat DataFrame
    with one row per movie and these columns:

        movie_id, title, release_year, vote_average,
        runtime, original_language,
        genres        (list of genre name strings),
        keywords      (list of keyword name strings),
        director      (single string or None)
    """
    session = SessionLocal()
    try:
        log("📦 Extracting movies from DB...")
        movies = session.query(Movie).all()
        log(f"   Found {len(movies):,} movies")

        # ── Genres per movie ─────────────────────────────────────
        log("   Loading genres...")
        genre_rows = (
            session.query(MovieGenre.movie_id, Genre.name)
            .join(Genre, Genre.id == MovieGenre.genre_id)
            .all()
        )
        genres_map = {}
        for movie_id, genre_name in genre_rows:
            genres_map.setdefault(movie_id, []).append(genre_name)

        # ── Keywords per movie ───────────────────────────────────
        log("   Loading keywords...")
        keyword_rows = (
            session.query(MovieKeyword.movie_id, Keyword.name)
            .join(Keyword, Keyword.id == MovieKeyword.keyword_id)
            .all()
        )
        keywords_map = {}
        for movie_id, kw_name in keyword_rows:
            keywords_map.setdefault(movie_id, []).append(kw_name)

        # ── Director per movie ───────────────────────────────────
        log("   Loading directors...")
        director_rows = (
            session.query(MovieDirector.movie_id, Person.name)
            .join(Person, Person.id == MovieDirector.person_id)
            .all()
        )
        director_map = {movie_id: name for movie_id, name in director_rows}
        
        # ── Cast per movie ───────────────────────────────────────
        log("   Loading cast...")
        cast_rows = (
            session.query(MovieCast.movie_id, Person.name)
            .join(Person, Person.id == MovieCast.person_id)
            .order_by(MovieCast.cast_order)
            .all()
        )
        cast_map = {}
        for movie_id, person_name in cast_rows:
            cast_map.setdefault(movie_id, []).append(person_name)

        # ── Assemble DataFrame ───────────────────────────────────
        log("   Assembling DataFrame...")
        records = []
        for m in movies:
            year = None
            if m.release_date and len(m.release_date) >= 4:
                try:
                    year = int(m.release_date[:4])
                except ValueError:
                    pass

            records.append({
                "movie_id":          m.id,
                "title":             m.title,
                "release_year":      year,
                "vote_average":      m.vote_average,
                "runtime":           m.runtime,
                "original_language": m.original_language or "unknown",
                "genres":            genres_map.get(m.id, []),
                "keywords":          keywords_map.get(m.id, []),
                "director":          director_map.get(m.id, None),
                "cast":              cast_map.get(m.id, []),          # ← new
                "text":              " ".join(filter(None, [          # ← new
                                         m.overview or "",
                                         m.tagline or ""
                                     ])).strip()
            })

        df = pd.DataFrame(records)
        log(f"✅ Extracted {len(df):,} movies into DataFrame")
        log(f"   Columns: {list(df.columns)}")
        return df

    finally:
        session.close()