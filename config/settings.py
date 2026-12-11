import os
from pathlib import Path
from datetime import date, timedelta

# ─── Root Paths ───────────────────────────────────────────────
ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
LOGS_DIR = ROOT_DIR / "logs"

DATA_DIR.mkdir(exist_ok=True)
LOGS_DIR.mkdir(exist_ok=True)

# ─── Database ─────────────────────────────────────────────────
# DATABASE_PATH lets a host (e.g. Azure App Service) keep the SQLite file on
# persistent storage such as /home/data/movies.db; defaults to data/movies.db.
DB_PATH = Path(os.getenv("DATABASE_PATH") or DATA_DIR / "movies.db")
DB_PATH.parent.mkdir(parents=True, exist_ok=True)
DATABASE_URL = f"sqlite:///{DB_PATH}"

# ─── Pipeline Behaviour ───────────────────────────────────────
ENRICH_BATCH_SIZE   = 50
ENRICH_CONCURRENCY  = 5
FETCH_PAGE_SIZE     = 20

# ─── TMDB Genre IDs ───────────────────────────────────────────
GENRE_IDS = {
    "action":       28,
    "adventure":    12,
    "animation":    16,
    "comedy":       35,
    "crime":        80,
    "documentary":  99,
    "drama":        18,
    "family":       10751,
    "fantasy":      14,
    "history":      36,
    "horror":       27,
    "music":        10402,
    "mystery":      9648,
    "romance":      10749,
    "sci_fi":       878,
    "thriller":     53,
    "war":          10752,
    "western":      37,
}

# ─── Language Codes ───────────────────────────────────────────
LANGUAGE_CODES = {
    "english": "en",
    "hindi": "hi",
    "marathi": "mr",
    "gujarati": "gu",
    "tamil": "ta",
    "telugu": "te",
    "kannada": "kn",
    "malayalam": "ml",
    "bengali": "bn",
    "punjabi": "pa",
    "odia": "or",
    "assamese": "as",
    "urdu": "ur",
    "japanese": "ja",
    "korean": "ko",
    "french": "fr",
    "german": "de",
    "italian": "it",
    "spanish": "es",
}

# ─── Country Codes ────────────────────────────────────────────
COUNTRY_CODES = {
    "india":        "IN",
    "usa":          "US",
    "uk":           "GB",
    "france":       "FR",
    "south_korea":  "KR",
    "japan":        "JP",
    "germany":      "DE",
    "italy":        "IT",
    "spain":        "ES",
}

# ─── Sort Options ─────────────────────────────────────────────
SORT_OPTIONS = {
    "popular":   "popularity.desc",
    "top_rated": "vote_average.desc",
    "newest":    "primary_release_date.desc",
    "oldest":    "primary_release_date.asc",
    "revenue":   "revenue.desc",
}

# ─── Dynamic Date Helpers ─────────────────────────────────────
def date_today() -> str:
    return date.today().isoformat()

def date_months_ago(months: int) -> str:
    return (date.today() - timedelta(days=months * 30)).isoformat()

def date_year_range(start: int, end: int) -> tuple[str, str]:
    return (f"{start}-01-01", f"{end}-12-31")

# ─── Admin console ────────────────────────────────────────────
# ARTIFACTS_ROOT holds versioned models (versions/<id>/ + active.json).
# On Azure point it at persistent storage, e.g. /home/data/ml_artifacts.
# BASELINE_ARTIFACTS_DIR is the model built into the image; it is imported as
# version "v0-baseline" the first time ARTIFACTS_ROOT has no versions.
BASELINE_ARTIFACTS_DIR = DATA_DIR / "ml_artifacts"
ARTIFACTS_ROOT = Path(os.getenv("ARTIFACTS_ROOT") or DATA_DIR / "model_registry")
BACKUP_DIR = Path(os.getenv("BACKUP_DIR") or DB_PATH.parent / "backups")
EVAL_REPORTS_DIR = DATA_DIR / "eval_reports"
# Existing user (by email) made admin at startup when no admin exists yet.
ADMIN_BOOTSTRAP_EMAIL = (os.getenv("ADMIN_BOOTSTRAP_EMAIL") or "").strip().lower()

# MovieLens users are stored as OFFSET + their MovieLens userId, so they can never
# share an id with an app account (ML-32M ids stop at ~201k; app ids count up from 1).
MOVIELENS_USER_OFFSET = 10_000_000

# Crew jobs kept by the enricher (besides "Director", stored separately)
CREW_JOBS = {
    "Screenplay": "Writing",
    "Writer": "Writing",
    "Story": "Writing",
    "Producer": "Production",
    "Executive Producer": "Production",
    "Original Music Composer": "Sound",
    "Music": "Sound",
    "Director of Photography": "Camera",
    "Editor": "Editing",
    "Casting": "Production",
}

# Film industries for the ingestion menu → TMDB discover params
INDUSTRIES = {
    "hollywood":   {"label": "Hollywood",   "language": "en", "country": "US", "group": "English"},
    "british":     {"label": "British",     "language": "en", "country": "GB", "group": "English"},
    "bollywood":   {"label": "Bollywood",   "language": "hi", "country": "IN", "group": "Indian"},
    "tollywood":   {"label": "Tollywood",   "language": "te", "country": None, "group": "Indian"},
    "kollywood":   {"label": "Kollywood",   "language": "ta", "country": None, "group": "Indian"},
    "mollywood":   {"label": "Mollywood",   "language": "ml", "country": None, "group": "Indian"},
    "sandalwood":  {"label": "Sandalwood",  "language": "kn", "country": None, "group": "Indian"},
    "marathi":     {"label": "Marathi",     "language": "mr", "country": None, "group": "Indian"},
    "gujarati":    {"label": "Dhollywood",  "language": "gu", "country": None, "group": "Indian"},
    "bengali":     {"label": "Bengali",     "language": "bn", "country": None, "group": "Indian"},
    "punjabi":     {"label": "Pollywood",   "language": "pa", "country": None, "group": "Indian"},
    "korean":      {"label": "Korean",      "language": "ko", "country": None, "group": "Asian"},
    "japanese":    {"label": "Japanese",    "language": "ja", "country": None, "group": "Asian"},
    "chinese":     {"label": "Chinese",     "language": "zh", "country": None, "group": "Asian"},
    "french":      {"label": "French",      "language": "fr", "country": None, "group": "European"},
    "spanish":     {"label": "Spanish",     "language": "es", "country": None, "group": "European"},
    "german":      {"label": "German",      "language": "de", "country": None, "group": "European"},
    "italian":     {"label": "Italian",     "language": "it", "country": None, "group": "European"},
}
