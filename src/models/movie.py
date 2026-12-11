from sqlalchemy import (
    Column, Integer, String, Float,
    ForeignKey, Text, UniqueConstraint, DateTime
)
from sqlalchemy.orm import relationship
from src.models.base import Base


# ─── Lookup Tables ────────────────────────────────────────────

class Collection(Base):
    __tablename__ = "collections"

    id   = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, unique=True, nullable=False)

    movies = relationship("Movie", back_populates="collection")


class Genre(Base):
    __tablename__ = "genres"

    id   = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, unique=True, nullable=False)

    movies = relationship("Movie", secondary="movie_genres", back_populates="genres")


class Person(Base):
    __tablename__ = "people"

    id   = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, unique=True, nullable=False)
    # TMDB profile photo path, found by name the first time the Taste Builder shows this person.
    # NULL: not looked up yet; "": looked up, TMDB has no photo.
    profile_path = Column(String, nullable=True)
    # TMDB person id (filled by the enricher / backfill); needed for with_cast / with_crew.
    tmdb_id = Column(Integer, nullable=True, index=True)

    cast_in     = relationship("Movie", secondary="movie_cast",      back_populates="cast")
    directed    = relationship("Movie", secondary="movie_directors",  back_populates="directors")


class Keyword(Base):
    __tablename__ = "keywords"

    id   = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, unique=True, nullable=False)

    movies = relationship("Movie", secondary="movie_keywords", back_populates="keywords")


class Country(Base):
    __tablename__ = "countries"

    id   = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, unique=True, nullable=False)

    movies = relationship("Movie", secondary="movie_countries", back_populates="countries")


class Company(Base):
    """Production company / studio (TMDB production_companies)."""
    __tablename__ = "companies"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    tmdb_id        = Column(Integer, unique=True, nullable=True, index=True)
    name           = Column(String, nullable=False, index=True)
    logo_path      = Column(String, nullable=True)
    origin_country = Column(String, nullable=True)

    movies = relationship("Movie", secondary="movie_companies", back_populates="companies")


class Language(Base):
    """Spoken language (ISO 639-1 code)."""
    __tablename__ = "languages"

    id   = Column(Integer, primary_key=True, autoincrement=True)
    code = Column(String, unique=True, nullable=False)
    name = Column(String, nullable=True)

    movies = relationship("Movie", secondary="movie_spoken_languages", back_populates="spoken_languages")


# ─── Association Tables ───────────────────────────────────────

class MovieGenre(Base):
    __tablename__ = "movie_genres"
    __table_args__ = (UniqueConstraint("movie_id", "genre_id"),)

    movie_id    = Column(Integer, ForeignKey("movies.id"),  primary_key=True)
    genre_id    = Column(Integer, ForeignKey("genres.id"),  primary_key=True)


class MovieCast(Base):
    __tablename__ = "movie_cast"
    __table_args__ = (UniqueConstraint("movie_id", "person_id"),)

    movie_id    = Column(Integer, ForeignKey("movies.id"),   primary_key=True)
    person_id   = Column(Integer, ForeignKey("people.id"),   primary_key=True)
    cast_order  = Column(Integer, default=0)


class MovieDirector(Base):
    __tablename__ = "movie_directors"
    __table_args__ = (UniqueConstraint("movie_id", "person_id"),)

    movie_id    = Column(Integer, ForeignKey("movies.id"),  primary_key=True)
    person_id   = Column(Integer, ForeignKey("people.id"),  primary_key=True)


class MovieKeyword(Base):
    __tablename__ = "movie_keywords"
    __table_args__ = (UniqueConstraint("movie_id", "keyword_id"),)

    movie_id    = Column(Integer, ForeignKey("movies.id"),    primary_key=True)
    keyword_id  = Column(Integer, ForeignKey("keywords.id"),  primary_key=True)


class MovieCountry(Base):
    __tablename__ = "movie_countries"
    __table_args__ = (UniqueConstraint("movie_id", "country_id"),)

    movie_id    = Column(Integer, ForeignKey("movies.id"),    primary_key=True)
    country_id  = Column(Integer, ForeignKey("countries.id"), primary_key=True)


class MovieCompany(Base):
    __tablename__ = "movie_companies"
    __table_args__ = (UniqueConstraint("movie_id", "company_id"),)

    movie_id    = Column(Integer, ForeignKey("movies.id"),    primary_key=True)
    company_id  = Column(Integer, ForeignKey("companies.id"), primary_key=True)


class MovieCrew(Base):
    """Crew beyond the director (writer, producer, composer, DoP, editor ...)."""
    __tablename__ = "movie_crew"

    movie_id    = Column(Integer, ForeignKey("movies.id"),  primary_key=True)
    person_id   = Column(Integer, ForeignKey("people.id"),  primary_key=True, index=True)
    job         = Column(String, primary_key=True)
    department  = Column(String, nullable=True)


class MovieSpokenLanguage(Base):
    __tablename__ = "movie_spoken_languages"
    __table_args__ = (UniqueConstraint("movie_id", "language_id"),)

    movie_id    = Column(Integer, ForeignKey("movies.id"),    primary_key=True)
    language_id = Column(Integer, ForeignKey("languages.id"), primary_key=True)


# ─── Core Movie Table ─────────────────────────────────────────

class Movie(Base):
    __tablename__ = "movies"

    id                  = Column(Integer, primary_key=True)
    title               = Column(String,  nullable=False)
    release_date        = Column(String)
    vote_average        = Column(Float,   default=0)
    vote_count          = Column(Integer, nullable=True)   # TMDB votes behind vote_average
    popularity          = Column(Float,   default=0)
    runtime             = Column(Integer, default=0)
    original_language   = Column(String)
    overview            = Column(Text)
    tagline             = Column(Text)
    poster_path         = Column(String, nullable=True)
    ingested_at         = Column(DateTime, nullable=True)   # when the pipeline added it
    # 1 once production companies / crew / spoken languages were fetched (new pipeline or backfill)
    details_version     = Column(Integer, nullable=True)

    collection_id = Column(Integer, ForeignKey("collections.id"), nullable=True)

    # ─── Relationships ────────────────────────────────────────
    collection  = relationship("Collection",  back_populates="movies")
    genres      = relationship("Genre",       secondary="movie_genres",    back_populates="movies")
    cast        = relationship("Person",      secondary="movie_cast",      back_populates="cast_in")
    directors   = relationship("Person",      secondary="movie_directors", back_populates="directed")
    keywords    = relationship("Keyword",     secondary="movie_keywords",  back_populates="movies")
    countries   = relationship("Country",     secondary="movie_countries", back_populates="movies")
    companies   = relationship("Company",     secondary="movie_companies", back_populates="movies")
    spoken_languages = relationship("Language", secondary="movie_spoken_languages", back_populates="movies")

    def __repr__(self):
        return f"<Movie id={self.id} title='{self.title}'>"
    
class Rating(Base):
    __tablename__ = "ratings"

    id       = Column(Integer, primary_key=True, autoincrement=True)
    movie_id = Column(Integer, ForeignKey("movies.id"), nullable=False, index=True)
    # MovieLens dataset user: settings.MOVIELENS_USER_OFFSET + MovieLens userId.
    # Not an app account (app taste data lives in the user_* tables), so no link to users.
    user_id  = Column(Integer, nullable=False, index=True)
    rating   = Column(Float, nullable=False)