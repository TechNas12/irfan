import contextlib
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from src.ml.recommender import HybridRecommender
from src.api.routes import recommend, movies, auth, preferences, personal, telegram
from src.models import SessionLocal, Movie
from src.telegram.bot import start_bot, stop_bot

@contextlib.asynccontextmanager
async def lifespan(app: FastAPI):
    print("Loading HybridRecommender artifacts...")
    app.state.recommender = HybridRecommender()
    await start_bot(app.state.recommender)
    yield
    await stop_bot()
    print("Shutting down...")

app = FastAPI(title="Movie Recommender API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(recommend.router, tags=["Recommend"])
app.include_router(movies.router, tags=["Movies"])
app.include_router(preferences.router)
app.include_router(personal.router, tags=["Recommend"])
app.include_router(telegram.router)


@app.get("/health")
def health_check():
    session = SessionLocal()
    try:
        movie_count = session.query(Movie).count()
        return {
            "status": "ok",
            "model_loaded": hasattr(app.state, "recommender"),
            "db_movies_count": movie_count
        }
    finally:
        session.close()

@app.get("/")
def root():
    return {"version": "v1.0.0","message": "Welcome to the Movie Recommender API.Use /docs for API details."}
