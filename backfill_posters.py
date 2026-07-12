import os
import time
import httpx
from dotenv import load_dotenv
# pyrefly: ignore [missing-import]
from src.models import SessionLocal, Movie
from time import perf_counter

load_dotenv()

BATCH_SIZE = 100

def backfill():
    session = SessionLocal()
    token = os.getenv("TMDB_BEARER_TOKEN")
    if not token:
        print("❌ TMDB_BEARER_TOKEN not found in .env")
        return

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
    }

    try:
        movies = session.query(Movie).filter(Movie.poster_path == None).all()
        if not movies:
            print("✅ No movies missing poster paths!")
            return

        total = len(movies)
        print(f"🎬 Found {total} movies missing posters. Backfilling one by one...")

        updated = 0
        failed = 0

        with httpx.Client(http2=False, timeout=15) as client:
            for i, movie in enumerate(movies):
                for attempt in range(3):
                    try:
                        response = client.get(
                            f"https://api.themoviedb.org/3/movie/{movie.id}",
                            headers=headers
                        )
                        if response.status_code == 200:
                            data = response.json()
                            poster = data.get("poster_path")
                            if poster:
                                session.query(Movie).filter(Movie.id == movie.id).update(
                                    {"poster_path": poster}
                                )
                                updated += 1
                            break
                        elif response.status_code == 429:
                            print(f"  ⚠️ Rate limited on movie {movie.id}, waiting 10s...")
                            time.sleep(10)
                        elif response.status_code == 404:
                            print(f"  ❌ Movie {movie.id} not found on TMDB.")
                            failed += 1
                            break
                        else:
                            print(f"  ❌ Failed for movie {movie.id}: HTTP {response.status_code}")
                            failed += 1
                            break
                    except Exception as e:
                        wait = 2 * (attempt + 1)
                        print(f"  ⚠️ Connection error on movie/{movie.id} (attempt {attempt + 1}/3), retrying in {wait}s: {e}")
                        time.sleep(wait)
                else:
                    print(f"  ❌ Failed to fetch movie {movie.id} after 3 attempts.")
                    failed += 1

                # Commit in batches or at the end
                if (i + 1) % BATCH_SIZE == 0 or (i + 1) == total:
                    session.commit()
                    print(f"  📦 Processed {i + 1}/{total} | {updated} updated | {failed} failed")

        print(f"\n✅ Backfill complete! {updated} posters updated, {failed} failed out of {total} total.")

    finally:
        session.close()

if __name__ == "__main__":
    start = perf_counter()
    backfill()
    end = perf_counter()
    print(f"✅ Backfill complete! ")
    print(f"⏱️  Total time: {end - start:.2f} seconds")
