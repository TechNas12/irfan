from datetime import datetime, timezone
from sqlalchemy.orm import Session
from src.models import (
    SessionLocal, Movie, Genre, Person,
    Keyword, Country, Collection, Company, Language,
    MovieCast, MovieDirector,
    MovieGenre, MovieKeyword, MovieCountry,
    MovieCompany, MovieCrew, MovieSpokenLanguage,
)

DETAILS_VERSION = 1   # movies.details_version once companies / crew / spoken languages are stored
from src.utils.logger import log, log_warn, log_error


class MovieStorage:

    def _get_or_create(self, session: Session, model, name: str):
        instance = session.query(model).filter_by(name=name).first()
        if not instance:
            instance = model(name=name)
            session.add(instance)
            session.flush()
        return instance

    def _person(self, session: Session, name: str, ids: dict = None):
        """Find a person by TMDB id, then by (unique) name; fill tmdb_id/photo when missing."""
        info = (ids or {}).get(name) or {}
        tmdb_id = info.get("tmdb_id")
        person = None
        if tmdb_id:
            person = session.query(Person).filter_by(tmdb_id=tmdb_id).first()
        if person is None:
            person = session.query(Person).filter_by(name=name).first()
        if person is None:
            person = Person(name=name)
            session.add(person)
        if tmdb_id and person.tmdb_id is None:
            person.tmdb_id = tmdb_id
        if info.get("profile_path") and not person.profile_path:
            person.profile_path = info["profile_path"]
        session.flush()
        return person

    def _company(self, session: Session, c: dict):
        company = None
        if c.get("tmdb_id"):
            company = session.query(Company).filter_by(tmdb_id=c["tmdb_id"]).first()
        if company is None:
            company = session.query(Company).filter_by(name=c["name"], tmdb_id=None).first()
        if company is None:
            company = Company(tmdb_id=c.get("tmdb_id"), name=c["name"])
            session.add(company)
        company.logo_path = c.get("logo_path") or company.logo_path
        company.origin_country = c.get("origin_country") or company.origin_country
        session.flush()
        return company

    def _language(self, session: Session, l: dict):
        lang = session.query(Language).filter_by(code=l["code"]).first()
        if lang is None:
            lang = Language(code=l["code"], name=l.get("name"))
            session.add(lang)
            session.flush()
        return lang

    def _save_details(self, session: Session, movie_id: int, movie: dict):
        """Companies, crew and spoken languages (idempotent; used by insert and backfill)."""
        ids = movie.get("people_ids") or {}
        for c in movie.get("production_companies", []):
            company = self._company(session, c)
            if not session.query(MovieCompany).filter_by(movie_id=movie_id, company_id=company.id).first():
                session.add(MovieCompany(movie_id=movie_id, company_id=company.id))

        for c in movie.get("crew", []):
            if not c.get("name"):
                continue
            person = self._person(session, c["name"], ids)
            if not session.query(MovieCrew).filter_by(movie_id=movie_id, person_id=person.id, job=c["job"]).first():
                session.add(MovieCrew(movie_id=movie_id, person_id=person.id,
                                      job=c["job"], department=c.get("department")))

        for l in movie.get("spoken_languages", []):
            lang = self._language(session, l)
            if not session.query(MovieSpokenLanguage).filter_by(movie_id=movie_id, language_id=lang.id).first():
                session.add(MovieSpokenLanguage(movie_id=movie_id, language_id=lang.id))

        # TMDB ids for the cast / director already linked to this movie
        for name in list(movie.get("top_cast", [])) + ([movie["director"]] if movie.get("director") else []):
            if name in ids:
                self._person(session, name, ids)

    def backfill_details(self, movies: list) -> int:
        """Store companies / crew / spoken languages for movies already in the DB."""
        session = SessionLocal()
        done = 0
        try:
            for movie in movies:
                m = session.get(Movie, movie["id"])
                if m is None:
                    continue
                self._save_details(session, m.id, movie)
                m.details_version = DETAILS_VERSION
                done += 1
                if done % 100 == 0:
                    session.commit()
            session.commit()
            return done
        except Exception as e:
            session.rollback()
            log_error(f"Backfill save failed: {e}")
            raise
        finally:
            session.close()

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
            vote_count        = movie.get("vote_count"),
            runtime           = movie.get("runtime", 0),
            original_language = movie.get("original_language", ""),
            overview          = movie.get("overview", ""),
            tagline           = movie.get("tagline", ""),
            poster_path       = movie.get("poster_path", None),
            collection        = collection,
            ingested_at       = datetime.now(timezone.utc).replace(tzinfo=None),
            details_version   = DETAILS_VERSION if "crew" in movie else None,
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
            person = self._person(session, name, movie.get("people_ids"))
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
            person = self._person(session, movie["director"], movie.get("people_ids"))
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

        # Companies, crew, spoken languages
        self._save_details(session, m.id, movie)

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
                "companies":   Company,
                "crew links":  MovieCrew,
            }
            for name, model in tables.items():
                count = session.query(model).count()
                log(f"  {name:<20} {count:>7} rows")

            log(f"{'='*40}")
        finally:
            session.close()