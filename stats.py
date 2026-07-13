import sqlite3
import os
from datetime import datetime

DB_PATH = "data\movies.db"  # Change this if your database is elsewhere

conn = sqlite3.connect(DB_PATH)
cur = conn.cursor()

# Core statistics
cur.execute("""
SELECT
    (SELECT COUNT(*) FROM movies),
    (SELECT COUNT(*) FROM genres),
    (SELECT COUNT(*) FROM keywords),
    (SELECT COUNT(*) FROM people),
    (SELECT COUNT(*) FROM countries),
    (SELECT COUNT(*) FROM collections),
    (SELECT MAX(release_date) FROM movies),
    (SELECT MIN(release_date) FROM movies WHERE release_date IS NOT NULL),
    (
        SELECT ROUND((page_count * page_size) / 1024.0 / 1024.0, 2)
        FROM pragma_page_count(), pragma_page_size()
    );
""")

(
    movies,
    genres,
    keywords,
    people,
    countries,
    collections,
    newest_movie,
    oldest_movie,
    db_size_mb,
) = cur.fetchone()

# Language distribution
cur.execute("""
SELECT
    original_language,
    COUNT(*) AS total
FROM movies
WHERE original_language IS NOT NULL
GROUP BY original_language
ORDER BY total DESC
LIMIT 10;
""")

languages = cur.fetchall()

# Last modified time
last_modified = datetime.fromtimestamp(
    os.path.getmtime(DB_PATH)
).strftime("%d/%m/%Y, %H:%M:%S")

print("=" * 60)
print("📊 DATABASE STATISTICS")
print("=" * 60)

print(f"🎬 Movies      : {movies:,}")
print(f"🎭 Genres      : {genres:,}")
print(f"🔑 Keywords    : {keywords:,}")
print(f"👥 People      : {people:,}")
print(f"🌍 Countries   : {countries:,}")
print(f"📦 Collections : {collections:,}")

print("\nDatabase Meta")
print("-" * 60)
print(f"Newest Movie : {newest_movie}")
print(f"Oldest Movie : {oldest_movie}")
print(f"DB Size      : {db_size_mb:.2f} MB")
print(f"Last Modified: {last_modified}")

print("\n🌐 Language Distribution")
print("-" * 60)

for lang, count in languages:
    print(f"{lang.upper():<4} {count:,}")

conn.close()