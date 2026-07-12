from sqlalchemy.orm import Session
from src.models import (
    SessionLocal, Movie, Genre, Person,
    Keyword, Country, Collection,
    MovieCast, MovieDirector,
    MovieGenre, MovieKeyword, MovieCountry
)
from src.utils.logger import log, log_warn, log_error


class MovieStorage:

    def _get_or_create(self, session: Session, model, name: str):
        instance = session.query(model).filter_by(name=name).first()
        if not instance:
            instance = model(name=name)
            session.add(instance)
            session.flush()
        return instance

    def _insert_movie(self, session: Session, movie: dict):
        # Skip if already exists
        if session.get(Movie, movie["id"]):
            return

        # Collection
        collection = None
        if movie.get("collection"):
            collection = self._get_or_create(session, Collection, movie["collection"])

        # Core movie — must be created and flushed before relationships
        m = Movie(
            id                = movie["id"],
            title             = movie["title"],
            release_date      = movie.get("release_date", ""),
            vote_average      = movie.get("vote_average", 0),
            popularity        = movie.get("popularity", 0),
            runtime           = movie.get("runtime", 0),
            original_language = movie.get("original_language", ""),
            overview          = movie.get("overview", ""),
            tagline           = movie.get("tagline", ""),
            poster_path       = movie.get("poster_path", None),
            collection        = collection
        )
        session.add(m)
        session.flush()  # m.id is now available for FK references

        # Genres
        seen_genres = set()
        for name in movie.get("genres", []):
            if not name or name in seen_genres: continue
            seen_genres.add(name)
            genre = self._get_or_create(session, Genre, name)
            if not session.query(MovieGenre).filter_by(
                movie_id=m.id, genre_id=genre.id
            ).first():
                session.add(MovieGenre(movie_id=m.id, genre_id=genre.id))

        # Cast — seen_cast prevents duplicate person per movie
        seen_cast = set()
        for order, name in enumerate(movie.get("top_cast", [])):
            if name in seen_cast:
                continue
            seen_cast.add(name)
            person = self._get_or_create(session, Person, name)
            if not session.query(MovieCast).filter_by(
                movie_id=m.id, person_id=person.id
            ).first():
                session.add(MovieCast(
                    movie_id=m.id,
                    person_id=person.id,
                    cast_order=order
                ))

        # Director
        if movie.get("director"):
            person = self._get_or_create(session, Person, movie["director"])
            if not session.query(MovieDirector).filter_by(
                movie_id=m.id, person_id=person.id
            ).first():
                session.add(MovieDirector(movie_id=m.id, person_id=person.id))

        # Keywords
        seen_keywords = set()
        for name in movie.get("keywords", []):
            if not name or name in seen_keywords: continue
            seen_keywords.add(name)
            kw = self._get_or_create(session, Keyword, name)
            if not session.query(MovieKeyword).filter_by(
                movie_id=m.id, keyword_id=kw.id
            ).first():
                session.add(MovieKeyword(movie_id=m.id, keyword_id=kw.id))

        # Countries
        seen_countries = set()
        for name in movie.get("production_countries", []):
            if not name or name in seen_countries: continue
            seen_countries.add(name)
            country = self._get_or_create(session, Country, name)
            if not session.query(MovieCountry).filter_by(
                movie_id=m.id, country_id=country.id
            ).first():
                session.add(MovieCountry(movie_id=m.id, country_id=country.id))

    def save(self, movies: list):
        if not movies:
            log("⏭️  No movies to save")
            return

        log(f"\n💾 Saving {len(movies)} movies to database")
        session = SessionLocal()

        try:
            for i, movie in enumerate(movies, 1):
                self._insert_movie(session, movie)
                if i % 500 == 0:
                    session.commit()
                    log(f"  Saved {i}/{len(movies)} movies...")

            session.commit()
            log(f"✅ All {len(movies)} movies saved to database")

        except Exception as e:
            session.rollback()
            log_error(f"Save failed: {e}")
            raise
        finally:
            session.close()

    def verify(self):
        session = SessionLocal()
        try:
            log(f"\n{'='*40}")
            log("📊 Database State")
            log(f"{'='*40}")

            tables = {
                "movies":      Movie,
                "genres":      Genre,
                "people":      Person,
                "keywords":    Keyword,
                "collections": Collection,
                "countries":   Country,
            }
            for name, model in tables.items():
                count = session.query(model).count()
                log(f"  {name:<20} {count:>7} rows")

            log(f"{'='*40}")
        finally:
            session.close()