import contextlib
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from src.api.routes import recommend, movies, auth, preferences, personal
from src.api.routes import admin_core, admin_ingest, admin_models
from src.models import SessionLocal, Movie, ensure_columns
from src.ml import registry
from src.admin import jobs, ingest as _ingest_jobs, models as admin_models_svc  # noqa: F401 (registers job handlers)
from src.admin.access import bootstrap_admin

@contextlib.asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_columns()
    bootstrap_admin()
    jobs.recover_interrupted()
    registry.ensure_baseline()
    print("Loading HybridRecommender artifacts...")
    app.state.recommender = registry.load_recommender()
    app.state.model_version = registry.get_active_id()
    admin_models_svc.attach_app(app)
    yield
    print("Shutting down...")

app = FastAPI(title="Movie Recommender API", lifespan=lifespan)

# Comma-separated list of allowed frontend origins, e.g.
# CORS_ORIGINS=https://my-movies-web.azurewebsites.net  (defaults to "*" for local dev)
_cors_origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(recommend.router, tags=["Recommend"])
app.include_router(movies.router, tags=["Movies"])
app.include_router(preferences.router)
app.include_router(personal.router, tags=["Recommend"])
app.include_router(admin_core.router)
app.include_router(admin_ingest.router)
app.include_router(admin_models.router)


@app.get("/health")
def health_check():
    session = SessionLocal()
    try:
        movie_count = session.query(Movie).count()
        return {
            "status": "ok",
            "model_loaded": hasattr(app.state, "recommender"),
            "model_version": getattr(app.state, "model_version", None),
            "db_movies_count": movie_count
        }
    finally:
        session.close()

@app.get("/")
def root():
    return {"version": "v1.0.0","message": "Welcome to the Movie Recommender API.Use /docs for API details."}
