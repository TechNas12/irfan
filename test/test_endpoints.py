import sys
import os
from pprint import pprint
import time  

sys.path.append(os.path.join(os.path.dirname(__file__), '..', 'src'))
from src.tmdb_client import TMDBClient

client = TMDBClient()
TEST_MOVIE_ID = 550

def test_discover():
    print("\n--- TEST 1: /discover/movie ---")
    data = client.get_discover(page=1)

    print(f"Total pages available : {data['total_pages']}")
    print(f"Movies on this page   : {len(data['results'])}")

    first = data['results'][0]
    print(f"\nFirst movie sample:")
    print(f"  ID               : {first['id']}")
    print(f"  Title            : {first['title']}")
    print(f"  Release date     : {first['release_date']}")
    print(f"  Vote average     : {first['vote_average']}")
    print(f"  Popularity score : {first['popularity']}")
    print(f"  Language         : {first['original_language']}")
    
def test_movie_detail():
    print("\n--- TEST 2: /movie/{id} ---")
    data = client.get_movie_detail(TEST_MOVIE_ID)
    print(f"\nRaw Response: \n{pprint(data)}")
    print(f"Title      : {data['title']}")
    print(f"Tagline    : {data['tagline']}")
    print(f"Overview   : {data['overview'][:80]}...")
    print(f"Runtime    : {data['runtime']} mins")
    print(f"Release    : {data['release_date']}")
    print(f"Rating     : {data['vote_average']}")
    print(f"Genres     : {[g['name'] for g in data['genres']]}")
    print(f"Countries  : {[c['name'] for c in data['production_countries']]}")
    print(f"Collection : {data['belongs_to_collection']}")
    
def test_movie_credits():
    print("\n--- TEST 3: /movie/{id}/credits ---")
    data = client.get_movie_credits(TEST_MOVIE_ID)

    top_cast = data['cast'][:3]
    director = next(
        (p for p in data['crew'] if p['job'] == 'Director'),
        None
    )

    print(f"Top 3 cast:")
    for actor in top_cast:
        print(f"  {actor['name']} as {actor['character']}")

    print(f"Director : {director['name'] if director else 'Not found'}")
    
    
def test_movie_keywords():
    print("\n--- TEST 4: /movie/{id}/keywords ---")
    data = client.get_movie_keywords(TEST_MOVIE_ID)

    keywords = [kw['name'] for kw in data['keywords']]
    print(f"Total keywords : {len(keywords)}")
    print(f"Keywords       : {keywords[:10]}")
    
if __name__ == "__main__":
    test_discover()
    time.sleep(1)
    test_movie_detail()
    time.sleep(1)
    test_movie_credits()
    time.sleep(1)
    test_movie_keywords()
    print("\n✅ All 4 endpoints verified successfully")