import csv
import os
from config.settings import MOVIELENS_USER_OFFSET
from src.models import SessionLocal, Rating, Movie, init_db
from src.utils.logger import log, log_warn


MOVIELENS_DIR = os.getenv("MOVIELENS_DIR", "ml-32m")
LINKS_FILE   = os.path.join(MOVIELENS_DIR, "links.csv")
RATINGS_FILE = os.path.join(MOVIELENS_DIR, "ratings.csv")


def dataset_available() -> bool:
    return os.path.exists(LINKS_FILE) and os.path.exists(RATINGS_FILE)

BATCH_SIZE        = 50_000
MIN_RATINGS_COUNT = 50       # skip movies with fewer ratings than this


def build_id_map(your_tmdb_ids: set) -> dict:
    """Returns {movielens_id_str: tmdb_id} for overlap movies only."""
    mapping = {}
    with open(LINKS_FILE, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            tmdb_raw = row["tmdbId"].strip()
            if not tmdb_raw:
                continue
            tmdb_id = int(tmdb_raw)
            if tmdb_id in your_tmdb_ids:
                mapping[row["movieId"]] = tmdb_id
    log(f"   ID map built: {len(mapping)} MovieLens IDs → TMDB IDs")
    return mapping


def count_ratings_per_movie(ml_ids: set) -> dict:
    """First pass — count ratings per MovieLens movie ID."""
    log("   Counting ratings per movie (first pass)...")
    counts = {}
    with open(RATINGS_FILE, encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            mid = row["movieId"]
            if mid in ml_ids:
                counts[mid] = counts.get(mid, 0) + 1
    return counts


def ingest():
    init_db()

    session = SessionLocal()
    try:
                # NEW — incremental, only unrated movies
        existing_count = session.query(Rating).count()
        already_rated  = {
            row.movie_id
            for row in session.query(Rating.movie_id).distinct().all()
        }
        all_tmdb_ids   = {row.id for row in session.query(Movie.id).all()}
        your_tmdb_ids  = all_tmdb_ids - already_rated   # only unrated movies

        if not your_tmdb_ids:
            log(f"⏭️  All movies already have ratings data — nothing to ingest")
            return

        log(f"   Total movies in DB      : {len(all_tmdb_ids):,}")
        log(f"   Already have ratings    : {len(already_rated):,}")
        log(f"   New movies to check     : {len(your_tmdb_ids):,}")

    finally:
        session.close()

    # Build MovieLens → TMDB ID map
    log("\n📂 Building ID map from links.csv...")
    id_map = build_id_map(your_tmdb_ids)

    # First pass — count ratings, filter sparse movies
    log("\n📊 First pass — filtering sparse movies...")
    counts = count_ratings_per_movie(set(id_map.keys()))
    qualified_ml_ids = {
        mid for mid, cnt in counts.items()
        if cnt >= MIN_RATINGS_COUNT
    }
    dropped = len(id_map) - len(qualified_ml_ids)
    log(f"   Movies with {MIN_RATINGS_COUNT}+ ratings : {len(qualified_ml_ids):,}")
    log(f"   Dropped (too sparse)         : {dropped:,}")

    # Second pass — stream ratings and insert in batches
    log("\n💾 Second pass — ingesting ratings...")
    batch   = []
    total   = 0
    skipped = 0

    session = SessionLocal()
    try:
        with open(RATINGS_FILE, encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                mid = row["movieId"]
                if mid not in qualified_ml_ids:
                    skipped += 1
                    continue

                batch.append(Rating(
                    movie_id = id_map[mid],
                    user_id  = MOVIELENS_USER_OFFSET + int(row["userId"]),
                    rating   = float(row["rating"])
                ))

                if len(batch) >= BATCH_SIZE:
                    session.bulk_save_objects(batch)
                    session.commit()
                    total += len(batch)
                    batch = []
                    log(f"   Ingested {total:,} ratings so far...")

        # Final batch
        if batch:
            session.bulk_save_objects(batch)
            session.commit()
            total += len(batch)

        log(f"\n✅ Ingestion complete")
        log(f"   Ratings inserted : {total:,}")
        log(f"   Rows skipped     : {skipped:,}")

    except Exception as e:
        session.rollback()
        log(f"❌ Ingestion failed: {e}")
        raise
    finally:
        session.close()


if __name__ == "__main__":
    ingest()