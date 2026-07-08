import time
from src.models import init_db
from src.pipeline.fetcher import MovieFetcher
from src.pipeline.enricher import MovieEnricher
from src.pipeline.storage import MovieStorage
from src.utils.logger import log, log_warn, log_error
from config.settings import (
    GENRE_IDS, LANGUAGE_CODES, COUNTRY_CODES,
    SORT_OPTIONS, date_today, date_months_ago, date_year_range
)
# Step 6 — sync ratings for any newly added movies
from src.pipeline.ratings_ingestor import ingest as ingest_ratings


# ─────────────────────────────────────────────────────────────
#  CONFIGURE YOUR FETCH HERE
#  Mix and match any params using the maps from config/settings
# ─────────────────────────────────────────────────────────────
FETCH_JOBS = [
    {
        "name": "Popular Hindi movies",
        "params": {
            "with_original_language": "hi",
            "sort_by":                "popularity.desc",
        },
        "count": 1500
    },
    {
        "name": "Popular Marathi movies",
        "params": {
            "with_original_language": "mr",
            "sort_by":                "popularity.desc",
        },
        "count": 300
    },
    {
        "name": "Popular Telugu movies",
        "params": {
            "with_original_language": "te",
            "sort_by":                "popularity.desc",
        },
        "count": 300
    },
    {
        "name": "Popular Tamil movies",
        "params": {
            "with_original_language": "ta",
            "sort_by":                "popularity.desc",
        },
        "count": 300
    },
    {
        "name": "Popular Malayalam movies",
        "params": {
            "with_original_language": "ml",
            "sort_by":                "popularity.desc",
        },
        "count": 300
    },
    {
        "name": "Popular Gujarati movies",
        "params": {
            "with_original_language": "gu",
            "sort_by":                "popularity.desc",
        },
        "count": 300
    }
]

# ─────────────────────────────────────────────────────────────
#  EXAMPLE CONFIGS — uncomment any block and add to FETCH_JOBS
# ─────────────────────────────────────────────────────────────

# # ── Indian movies from the 90s ────────────────────────────────
# start, end = date_year_range(1990, 1999)
# FETCH_JOBS.append({
#     "name": "Indian movies from the 90s",
#     "params": {
#         "with_origin_country":        COUNTRY_CODES["india"],
#         "primary_release_date.gte":   start,
#         "primary_release_date.lte":   end,
#         "sort_by":                    SORT_OPTIONS["popular"],
#     },
#     "count": 500
# })

# # ── Top rated Korean thrillers ────────────────────────────────
# FETCH_JOBS.append({
#     "name": "Top rated Korean thrillers",
#     "params": {
#         "with_original_language":  LANGUAGE_CODES["korean"],
#         "with_genres":             GENRE_IDS["thriller"],
#         "vote_average.gte":        7.5,
#         "vote_count.gte":          200,
#         "sort_by":                 SORT_OPTIONS["top_rated"],
#     },
#     "count": 200
# })

# # ── Recent releases (last 6 months) ───────────────────────────
# FETCH_JOBS.append({
#     "name": "Recent releases (last 6 months)",
#     "params": {
#         "primary_release_date.gte": date_months_ago(6),
#         "primary_release_date.lte": date_today(),
#         "sort_by":                  SORT_OPTIONS["newest"],
#     },
#     "count": 300
# })

# # ── Amitabh Bachchan movies ───────────────────────────────────
# FETCH_JOBS.append({
#     "name": "Amitabh Bachchan movies",
#     "params": {
#         "with_cast":  10912,
#         "sort_by":    SORT_OPTIONS["popular"],
#     },
#     "count": 100
# })

# # ── Bollywood action ──────────────────────────────────────────
# FETCH_JOBS.append({
#     "name": "Bollywood action",
#     "params": {
#         "with_original_language":  LANGUAGE_CODES["hindi"],
#         "with_genres":             GENRE_IDS["action"],
#         "sort_by":                 SORT_OPTIONS["popular"],
#     },
#     "count": 300
# })

# # ── Classic English cinema ────────────────────────────────────
# start, end = date_year_range(1950, 1990)
# FETCH_JOBS.append({
#     "name": "Classic English cinema",
#     "params": {
#         "with_original_language":   LANGUAGE_CODES["english"],
#         "primary_release_date.gte": start,
#         "primary_release_date.lte": end,
#         "vote_average.gte":         7.0,
#         "sort_by":                  SORT_OPTIONS["top_rated"],
#     },
#     "count": 500
# })

# # ── Top English films 1960s-1970s (best MovieLens overlap boost) ──
# start, end = date_year_range(1960, 1979)
# FETCH_JOBS.append({
#     "name": "Top English films 1960s-1970s",
#     "params": {
#         "with_original_language":   "en",
#         "primary_release_date.gte": start,
#         "primary_release_date.lte": end,
#         "vote_average.gte":         6.5,
#         "vote_count.gte":           100,
#         "sort_by":                  SORT_OPTIONS["top_rated"],
#     },
#     "count": 800
# })

# # ── Top English films 1980s-1990s (fill mainstream gap) ──────────
# start, end = date_year_range(1980, 1999)
# FETCH_JOBS.append({
#     "name": "Top English films 1980s-1990s",
#     "params": {
#         "with_original_language":   "en",
#         "primary_release_date.gte": start,
#         "primary_release_date.lte": end,
#         "vote_average.gte":         6.5,
#         "vote_count.gte":           200,
#         "sort_by":                  SORT_OPTIONS["top_rated"],
#     },
#     "count": 1000
# })

# # ── Top English films 2000s-2010s (modern mainstream) ────────────
# start, end = date_year_range(2000, 2019)
# FETCH_JOBS.append({
#     "name": "Top English films 2000s-2010s",
#     "params": {
#         "with_original_language":   "en",
#         "primary_release_date.gte": start,
#         "primary_release_date.lte": end,
#         "vote_average.gte":         6.5,
#         "vote_count.gte":           300,
#         "sort_by":                  SORT_OPTIONS["top_rated"],
#     },
#     "count": 1000
# })

# # ── French cinema (strong MovieLens presence) ─────────────────────
# FETCH_JOBS.append({
#     "name": "French cinema",
#     "params": {
#         "with_original_language":  "fr",
#         "vote_average.gte":        6.5,
#         "vote_count.gte":          100,
#         "sort_by":                 SORT_OPTIONS["top_rated"],
#     },
#     "count": 400
# })

# # ── German + Spanish cinema ───────────────────────────────────────
# FETCH_JOBS.append({
#     "name": "German + Spanish cinema",
#     "params": {
#         "with_original_language":  "de",
#         "vote_average.gte":        6.5,
#         "vote_count.gte":          100,
#         "sort_by":                 SORT_OPTIONS["top_rated"],
#     },
#     "count": 300
# })

# # ── Japanese cinema (you have 263, boost to 500+) ─────────────────
# FETCH_JOBS.append({
#     "name": "Japanese cinema",
#     "params": {
#         "with_original_language":  "ja",
#         "vote_average.gte":        6.5,
#         "vote_count.gte":          100,
#         "sort_by":                 SORT_OPTIONS["top_rated"],
#     },
#     "count": 400
# })

# # ── War films (very thin at 171) ──────────────────────────────────
# FETCH_JOBS.append({
#     "name": "War films",
#     "params": {
#         "with_genres":      GENRE_IDS["war"],
#         "vote_average.gte": 6.5,
#         "vote_count.gte":   200,
#         "sort_by":          SORT_OPTIONS["top_rated"],
#     },
#     "count": 200
# })

# # ── S. S. Rajamouli films ─────────────────────────────────────
# FETCH_JOBS.append({
#     "name": "S. S. Rajamouli films",
#     "params": {
#         "with_crew": 147021,
#         "sort_by":   "popularity.desc",
#     },
#     "count": 150
# })
# FETCH_PARAMS = {
#     "with_original_language":  "fr",
#     "vote_average.gte":        6.5,
#     "vote_count.gte":          100,
#     "sort_by":                 SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 400

# ── German + Spanish cinema ───────────────────────────────────────
# FETCH_PARAMS = {
#     "with_original_language":  "de",
#     "vote_average.gte":        6.5,
#     "vote_count.gte":          100,
#     "sort_by":                 SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 300

# ── Japanese cinema (you have 263, boost to 500+) ─────────────────
# FETCH_PARAMS = {
#     "with_original_language":  "ja",
#     "vote_average.gte":        6.5,
#     "vote_count.gte":          100,
#     "sort_by":                 SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 400

# ── War films (very thin at 171) ──────────────────────────────────
# FETCH_PARAMS = {
#     "with_genres":      GENRE_IDS["war"],
#     "vote_average.gte": 6.5,
#     "vote_count.gte":   200,
#     "sort_by":          SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 
# # ── S. S. Rajamouli films ─────────────────────────────────────
# FETCH_PARAMS = {
#     "with_crew": 147021,
#     "sort_by":   "popularity.desc",
# }
# FETCH_COUNT = 150


# ─────────────────────────────────────────────────────────────
#  PIPELINE — do not edit below this line

def run():
    start = time.time()

    log("=" * 45)
    log("🚀 Movie Recommender Pipeline")
    log("=" * 45)

    # Step 1 — ensure DB schema exists
    init_db()
    log("✅ Database ready")

    total_new_movies = 0
    total_failed = 0

    for idx, job in enumerate(FETCH_JOBS, 1):
        job_name = job.get("name", f"Job {idx}")
        params = job.get("params", {})
        count = job.get("count", 100)

        log(f"\n▶️ Starting Job {idx}/{len(FETCH_JOBS)}: {job_name}")
        log(f"   Fetch count : {count}")
        log(f"   Params      : {params}")

        # Step 2 — fetch new movie IDs from TMDB
        fetcher    = MovieFetcher()
        new_movies = fetcher.fetch(params=params, count=count)

        if not new_movies:
            log(f"✅ Nothing new to add for this job — all movies already in database")
            continue

        # Step 3 — enrich each new movie
        enricher = MovieEnricher()
        enriched = enricher.enrich(new_movies)

        # Step 4 — save to database
        storage = MovieStorage()
        storage.save(enriched)

        total_new_movies += len(enriched)
        total_failed += len(enricher.failed_ids)
        if enricher.failed_ids:
            log_warn(f"   Failed IDs in this job: {enricher.failed_ids}")

    # Step 5 — verify final state
    log("\n📊 Verifying final state...")
    storage = MovieStorage()
    storage.verify()

    elapsed = round(time.time() - start, 2)
    log(f"\n🎉 Pipeline complete in {elapsed}s")
    log(f"   Total new movies added : {total_new_movies}")
    log(f"   Total failed           : {total_failed}")

    # Step 6
    if total_new_movies > 0:
        log("\n🔄 Syncing MovieLens ratings for new movies...")
        try:
            ingest_ratings()
        except Exception as e:
            log_error(f"Failed to sync ratings: {e}")


if __name__ == "__main__":
    run()