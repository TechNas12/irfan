from pathlib import Path
from datetime import date, timedelta

# ─── Root Paths ───────────────────────────────────────────────
ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
LOGS_DIR = ROOT_DIR / "logs"

DATA_DIR.mkdir(exist_ok=True)
LOGS_DIR.mkdir(exist_ok=True)

# ─── Database ─────────────────────────────────────────────────
DATABASE_URL = f"sqlite:///{DATA_DIR / 'movies.db'}"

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