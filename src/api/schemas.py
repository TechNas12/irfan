from typing import List, Optional
from pydantic import BaseModel, Field


class MovieCard(BaseModel):
    id: int = Field(alias="movie_id")
    title: str
    year: str
    vote_average: float
    overview: str
    genres: List[str]
    score: Optional[float] = None
    source: Optional[str] = None
    poster_path: Optional[str] = None
    
    class Config:
        populate_by_name = True


class MovieDetail(MovieCard):
    runtime: int
    original_language: str
    director: str
    cast: List[str]
    keywords: List[str]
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
