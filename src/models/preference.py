from sqlalchemy import Column, Integer, String, Float, ForeignKey, Text, UniqueConstraint, DateTime
from sqlalchemy.orm import relationship
import datetime
from src.models.base import Base

class UserPreference(Base):
    __tablename__ = "user_preferences"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    preferred_languages = Column(Text, default="[]")  # JSON array
    dubbed_languages = Column(Text, default="[]")     # JSON array
    preferred_genres = Column(Text, default="[]")     # JSON array
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    user = relationship("User", back_populates="preference")


class UserWatchedMovie(Base):
    __tablename__ = "user_watched_movies"
    __table_args__ = (UniqueConstraint("user_id", "movie_id"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    movie_id = Column(Integer, ForeignKey("movies.id"), index=True, nullable=False)
    rating = Column(Float, nullable=False)  # 1.0 - 10.0
    added_at = Column(DateTime, default=datetime.datetime.utcnow)

    user = relationship("User", back_populates="watched_movies")
    movie = relationship("Movie")


class UserFavouritePerson(Base):
    __tablename__ = "user_favourite_people"
    __table_args__ = (UniqueConstraint("user_id", "person_id", "role"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    person_id = Column(Integer, ForeignKey("people.id"), index=True, nullable=False)
    role = Column(String, nullable=False)  # 'director' or 'actor'
    added_at = Column(DateTime, default=datetime.datetime.utcnow)

    user = relationship("User", back_populates="favourite_people")
    person = relationship("Person")
