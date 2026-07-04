# 🎬 Movie Recommender

A hybrid movie recommendation engine that combines **collaborative filtering** (ALS on MovieLens 32M ratings) with **content-based similarity** (TF-IDF, sentence embeddings, genre/cast/director signals) to produce high-quality "similar movie" recommendations.

The system ships as three composable scripts — *ingest*, *train*, *recommend* — backed by a SQLite database of ~10K movies sourced from the TMDB API.

---

## ✨ Key Features

- **Hybrid scoring** — blends collaborative and content signals with configurable weights (default 60/40)
- **Rich content features** — genres, directors, cast, keywords (TF-IDF), plot embeddings (`all-MiniLM-L6-v2`), language, runtime, and rating
- **Collaborative filtering** — Alternating Least Squares (ALS) trained on positive ratings (≥ 4.0) from the MovieLens 32M dataset
- **Flexible data pipeline** — fetch any slice of TMDB's catalog by genre, language, country, date range, person, or any combination
- **Incremental ingestion** — only fetches/enriches/rates movies not already in the database
- **Preference-based fallback** — when no anchor movie is provided, ranks candidates using a Bayesian average of rating and popularity
- **Structured logging** — all pipeline output is written via `structlog`

---

## 📁 Project Structure

```
movie-recommender/
│
├── config/
│   └── settings.py              # All constants: DB path, TMDB maps, date helpers
│
├── src/
│   ├── models/                  # SQLAlchemy ORM layer
│   │   ├── base.py              # Declarative base + engine setup
│   │   └── movie.py             # Movie, Genre, Person, Keyword, Rating, etc.
│   │
│   ├── pipeline/                # Data ingestion from TMDB + MovieLens
│   │   ├── client.py            # Async TMDB API client (httpx + retry logic)
│   │   ├── fetcher.py           # Discover endpoint → new movie IDs
│   │   ├── enricher.py          # Detail + credits + keywords enrichment
│   │   ├── storage.py           # ORM-based persistence
│   │   └── ratings_ingestor.py  # MovieLens CSV → ratings table (incremental)
│   │
│   ├── ml/                      # Machine learning models
│   │   ├── feature_extractor.py # DB → flat DataFrame
│   │   ├── feature_builder.py   # DataFrame → weighted sparse feature matrix
│   │   ├── collab_model.py      # ALS training on user-item interactions
│   │   ├── content_model.py     # L2-normalized content matrix (dot product = cosine sim)
│   │   └── recommender.py       # HybridRecommender — blends all signals
│   │
│   ├── recommender/
│   │   └── build_features.py    # Helper for feature pipeline
│   │
│   └── utils/
│       └── logger.py            # structlog configuration
│
├── prompts/
│   └── TMDB_FETCH_PARAMS_PROMPT.md  # LLM prompt for generating pipeline configs
│
├── data/                        # Runtime data (gitignored)
│   ├── movies.db                # SQLite database (~1 GB)
│   └── ml_artifacts/            # Trained model pickles (~140 MB total)
│
├── ml-32m/                      # MovieLens 32M dataset (gitignored)
│
├── logs/                        # Pipeline logs (gitignored)
│
├── test/
│   └── test_endpoints.py        # TMDB API endpoint smoke tests
│
├── run_pipeline.py              # Step 1 — Fetch, enrich, store, sync ratings
├── run_train.py                 # Step 2 — Extract features, train models
├── run_recommender.py           # Step 3 — Query the hybrid recommender
├── run_full.py                  # Steps 1+2 combined
├── pyproject.toml
└── .env                         # TMDB_BEARER_TOKEN (not committed)
```

---

## 🚀 Getting Started

### Prerequisites

| Requirement | Version |
|---|---|
| Python | ≥ 3.12 |
| [uv](https://docs.astral.sh/uv/) | latest (recommended package manager) |
| TMDB API token | [Get one here](https://www.themoviedb.org/settings/api) |
| MovieLens 32M | [Download](https://grouplens.org/datasets/movielens/32m/) |

### 1. Clone & install

```bash
git clone https://github.com/TechNas12/movie_recommender.git
cd movie_recommender

# Install dependencies with uv (or pip)
uv sync
```

### 2. Configure environment

Create a `.env` file in the project root:

```env
TMDB_BEARER_TOKEN=your_tmdb_bearer_token_here
```

### 3. Download MovieLens 32M

Download and extract the [MovieLens 32M dataset](https://grouplens.org/datasets/movielens/32m/) into the `ml-32m/` directory so the file layout looks like:

```
ml-32m/
├── links.csv
├── movies.csv
├── ratings.csv
└── tags.csv
```

---

## 🔧 Usage

### Option A — Run the full pipeline (ingest + train)

```bash
python run_full.py
```

This runs data ingestion followed by model training in one shot.

### Option B — Run each stage independently

#### 1. Data Pipeline

Edit the `FETCH_PARAMS` block at the top of `run_pipeline.py` to choose what movies to fetch, then run:

```bash
python run_pipeline.py
```

The pipeline will:
1. Initialize the database schema
2. Fetch movie IDs from TMDB Discover API
3. Enrich each movie with details, credits, and keywords
4. Save everything to SQLite via the ORM
5. Sync MovieLens ratings for newly added movies

**Example fetch configs** (uncomment in `run_pipeline.py`):

```python
# Top rated Korean thrillers
FETCH_PARAMS = {
    "with_original_language":  "ko",
    "with_genres":             53,
    "vote_average.gte":        7.5,
    "vote_count.gte":          200,
    "sort_by":                 "vote_average.desc",
}
FETCH_COUNT = 200
```

> **Tip:** Use the LLM prompt in `prompts/TMDB_FETCH_PARAMS_PROMPT.md` to generate fetch configs from natural language queries.

#### 2. Model Training

```bash
python run_train.py
```

Training steps:
1. **Feature Extraction** — pulls all movies from DB into a DataFrame
2. **Feature Engineering** — builds a weighted sparse matrix from genres, language, director, cast, keywords (TF-IDF), numerical features, and plot embeddings (sentence-transformers)
3. **Collaborative Filtering** — trains an ALS model on positive MovieLens ratings
4. **Content Model** — L2-normalizes the feature matrix for fast cosine similarity via dot product

Artifacts are saved to `data/ml_artifacts/`.

#### 3. Recommendations

```bash
python run_recommender.py
```

**Programmatic usage:**

```python
from src.ml.recommender import HybridRecommender

rec = HybridRecommender()

# Similar to a specific movie
results = rec.recommend(anchor_movie_id=155, n=10)  # The Dark Knight

# Filter by language and year
results = rec.recommend(
    filters={"language": "ko", "year_from": 2000},
    n=10
)

# Anchor + genre filter
results = rec.recommend(
    anchor_movie_id=157336,  # Interstellar
    filters={"genres": ["Science Fiction"]},
    n=10
)
```

Each result is a dict:
```python
{"movie_id": int, "score": float, "source": "hybrid" | "collaborative" | "content" | "preference"}
```

---

## 🧠 How the Hybrid Recommender Works

```
                    ┌──────────────────┐
                    │   Anchor Movie   │
                    └────────┬─────────┘
                             │
              ┌──────────────┴──────────────┐
              ▼                             ▼
   ┌─────────────────────┐      ┌────────────────────────┐
   │  Content Similarity │      │  Collab Similarity     │
   │  (sparse dot prod)  │      │  (ALS cosine)          │
   │  weight: 0.4        │      │  weight: 0.6           │
   └──────────┬──────────┘      └───────────┬────────────┘
              │                             │
              └──────────────┬──────────────┘
                             ▼
                    ┌──────────────────┐
                    │  Blended Score   │──→ + optional genre filter
                    └────────┬─────────┘    + optional preference boost
                             │
                             ▼
                    ┌──────────────────┐
                    │   Top-N Results  │
                    └──────────────────┘
```

| Signal | What it captures | Source |
|---|---|---|
| **Collaborative** | "Users who liked X also liked Y" | ALS on MovieLens 32M (50-dim embeddings) |
| **Content** | Genre, director, cast, keywords, plot semantics, language | Weighted sparse matrix + sentence-transformers |
| **Preference** | Bayesian-averaged quality score when no anchor is given | TMDB vote average + popularity |

---

## 🗃️ Database Schema

SQLite database at `data/movies.db`, managed via SQLAlchemy ORM.

### Core Tables

| Table | Rows (approx) | Description |
|---|---|---|
| `movies` | ~9,900 | Title, release date, rating, popularity, runtime, language, overview, tagline |
| `genres` | 19 | Action, Drama, Comedy, etc. |
| `people` | ~26,800 | Combined actors + directors |
| `keywords` | ~17,700 | Plot descriptors (e.g. "time travel", "nihilism") |
| `collections` | ~1,400 | Franchise groupings (e.g. "The Dark Knight Collection") |
| `countries` | 118 | Production countries |
| `ratings` | millions | MovieLens user ratings (userId, movieId, rating) |

### Association Tables

`movie_genres`, `movie_cast`, `movie_directors`, `movie_keywords`, `movie_countries` — all many-to-many links with composite primary keys.

---

## ⚙️ Configuration

All tunable constants live in [`config/settings.py`](config/settings.py):

| Constant | Default | Description |
|---|---|---|
| `ENRICH_BATCH_SIZE` | 50 | Movies enriched per async batch |
| `ENRICH_CONCURRENCY` | 5 | Concurrent TMDB API requests |
| `FETCH_PAGE_SIZE` | 20 | Results per TMDB discover page |

Feature weights in [`src/ml/feature_builder.py`](src/ml/feature_builder.py):

| Feature | Weight |
|---|---|
| Director | 4.0 |
| Genre | 3.0 |
| Cast | 3.0 |
| Language | 2.0 |
| Text (embeddings) | 2.0 |
| Keywords (TF-IDF) | 1.5 |
| Numerical | 1.0 |

Hybrid blend weights in [`src/ml/recommender.py`](src/ml/recommender.py):

| Model | Weight |
|---|---|
| Collaborative | 0.6 |
| Content | 0.4 |

---

## 📦 Dependencies

| Package | Purpose |
|---|---|
| `httpx[http2]` | Async HTTP client for TMDB API |
| `sqlalchemy` | ORM and database management |
| `implicit` | ALS collaborative filtering |
| `scikit-learn` | TF-IDF, cosine similarity, normalization |
| `sentence-transformers` | Plot/tagline semantic embeddings |
| `pandas` / `numpy` | Data manipulation |
| `pydantic` / `pydantic-settings` | Settings validation |
| `structlog` | Structured logging |
| `python-dotenv` | Environment variable loading |

---

## 📄 License

This project is for personal/educational use.

Movie data is sourced from [TMDB](https://www.themoviedb.org/). Ratings data is from [MovieLens 32M](https://grouplens.org/datasets/movielens/32m/) by GroupLens Research.

> This product uses the TMDB API but is not endorsed or certified by TMDB.
