from typing import List, Optional
from pydantic import BaseModel, Field


class MovieCard(BaseModel):
    id: int = Field(alias="movie_id")
    title: str
    year: str
    vote_average: float
    overview: str
    genres: List[str]
    keywords: List[str] = []
    score: Optional[float] = None
    source: Optional[str] = None
    poster_path: Optional[str] = None
    original_language: Optional[str] = None
    
    class Config:
        populate_by_name = True


class MovieDetail(MovieCard):
    runtime: int
    director: str
    cast: List[str]
    similar_movies: List[MovieCard] = []


class RecommendRequest(BaseModel):
    anchor_movie_id: Optional[int] = None
    anchor_movie_title: Optional[str] = None
    filters: Optional[dict] = None
    n: int = Field(default=10, ge=1, le=50)


class RecommendResponse(BaseModel):
    results: List[MovieCard]
    query_time_ms: float
    anchor_movie: Optional[str] = None


class SearchRequest(BaseModel):
    query: str
    n: int = Field(default=10, ge=1, le=50)


class UserCreate(BaseModel):
    username: str
    email: str
    password: str = Field(..., min_length=8)

class UserLogin(BaseModel):
    email: str
    password: str

class UserResponse(BaseModel):
    id: int
    username: str
    email: str
    avatar_style: str = "bottts-neutral"
    accent_color: str = "#D4A017"
    is_admin: bool = False

    class Config:
        from_attributes = True

class UserUpdate(BaseModel):
    avatar_style: Optional[str] = None
    accent_color: Optional[str] = None

class Token(BaseModel):
    access_token: str
    token_type: str


class WatchedMovieEntry(BaseModel):
    movie_id: int
    rating: float = Field(..., ge=1.0, le=10.0)

class PreferenceUpdate(BaseModel):
    preferred_languages: List[str] = []
    dubbed_languages: List[str] = []
    preferred_genres: List[str] = []
    watched_movies: List[WatchedMovieEntry] = []
    favourite_directors: List[int] = []
    favourite_actors: List[int] = []

class WatchedMovieResponse(BaseModel):
    movie_id: int
    title: str
    year: str
    poster_path: Optional[str] = None
    rating: float

class PersonResponse(BaseModel):
    id: int
    name: str
    profile_path: Optional[str] = None

class PreferenceResponse(BaseModel):
    preferred_languages: List[str] = []
    dubbed_languages: List[str] = []
    preferred_genres: List[str] = []
    watched_movies: List[WatchedMovieResponse] = []
    favourite_directors: List[PersonResponse] = []
    favourite_actors: List[PersonResponse] = []

class PersonSearchResult(BaseModel):
    id: int
    name: str
    profile_path: Optional[str] = None
    film_count: int = 0
    known_for: Optional[str] = None

class LanguageStat(BaseModel):
    code: str
    count: int
