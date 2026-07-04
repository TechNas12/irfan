from src.ml.recommender import HybridRecommender
from src.models import SessionLocal, Movie


def show_recommendations(results: list, header: str):
    session = SessionLocal()
    try:
        print(f"\n{'='*55}")
        print(f" {header}")
        print(f"{'='*55}")
        for rank, r in enumerate(results, 1):
            m = session.get(Movie, r["movie_id"])
            if not m:
                continue
            title = m.title
            year  = m.release_date[:4] if m.release_date else "????"
            print(
                f"  {rank:>2}. {title:<38} "
                f"{year}  {r['score']:.3f}  [{r['source']}]"
            )
    finally:
        session.close()


if __name__ == "__main__":
    rec = HybridRecommender()

    # Test 1 — anchor movie with collab + content
    results = rec.recommend(anchor_movie_id=155, n=10)  # The Dark Knight
    show_recommendations(results, "Similar to: The Dark Knight")

    # Test 2 — anchor movie that's Bollywood
    results = rec.recommend(anchor_movie_id=19404, n=10)  # DDLJ
    show_recommendations(results, "Similar to: Dilwale Dulhania Le Jayenge")

    # Test 3 — preference query, no anchor
    results = rec.recommend(
        filters={"language": "ko", "year_from": 2000},
        n=10
    )
    show_recommendations(results, "Korean films from 2000 onwards")

    # Test 4 — anchor + genre filter
    results = rec.recommend(
        anchor_movie_id=157336,   # Interstellar
        filters={"genres": ["Science Fiction"]},
        n=10
    )
    show_recommendations(results, "Sci-Fi similar to: Interstellar")
    
    results = rec.recommend(
        anchor_movie_id=5559,
        n=10
    )
    show_recommendations(results, "Bee Recommendations...")
    
    results = rec.recommend(
        anchor_movie_id=603,
        n=10
    )
    show_recommendations(results, "'The Matrix' Recommendations...")
    
    results = rec.recommend(
        anchor_movie_id=603,
        n=10
    )
    show_recommendations(results, "'The Matrix' Recommendations...")
    
    results = rec.recommend(
        anchor_movie_id=350312,
        n=10
    )
    show_recommendations(results, "'Bahubali 2' Recommendations...")
    
    results = rec.recommend(
        anchor_movie_id=1339713,
        n=10
    )
    show_recommendations(results, "'Obsessions' Recommendations...")