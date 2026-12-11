from sqlalchemy import Column, Integer, String, Boolean
from sqlalchemy.orm import relationship
from src.models.base import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String, unique=True, index=True, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    avatar_style = Column(String, default="bottts-neutral")
    accent_color = Column(String, default="#D4A017")
    is_admin = Column(Boolean, default=False, nullable=False, server_default="0")

    preference = relationship("UserPreference", back_populates="user", uselist=False)
    watched_movies = relationship("UserWatchedMovie", back_populates="user")
    favourite_people = relationship("UserFavouritePerson", back_populates="user")

    def __repr__(self):
        return f"<User id={self.id} username='{self.username}'>"
