<p align="center">
  <img src="https://img.shields.io/badge/python-3.12+-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/Telegram_Bot-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Telegram" />
  <img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/scikit--learn-F7931E?style=for-the-badge&logo=scikit-learn&logoColor=white" alt="scikit-learn" />
</p>

<h1 align="center">Irfan</h1>

<p align="center">
  <strong>A full-stack hybrid movie recommendation engine with Telegram bot integration</strong><br/>
  Collaborative filtering · Content-based similarity · Personalised user profiles · Telegram bot<br/>
  Powered by MovieLens 32M ratings, TMDB metadata, and sentence-transformer embeddings
</p>

---

## Overview

Movie Recommender is an end-to-end recommendation system that combines **collaborative filtering** (ALS on 32M+ ratings) with **content-based similarity** (TF-IDF, sentence embeddings, genre/cast/director signals) to deliver high-quality "similar movie" recommendations.

The system is composed of three layers:

| Layer | Technology | Purpose |
|---|---|---|
| **Data Pipeline** | Python, async TMDB client, MovieLens CSV | Fetch, enrich, and store ~10K movies |
| **REST API** | FastAPI, SQLAlchemy, JWT auth | Serve recommendations, search, user preferences |
| **Web Frontend** | Next.js 16, React 19, Tailwind CSS 4 | Browse, search, discover, and get personalised picks |
| **Telegram Bot** | python-telegram-bot, inline keyboards | Trending movies, personalised carousel, account linking |

---

## ✨ Key Features

- **Hybrid scoring** — blends collaborative and content signals with configurable weights (default 60/40)
- **Rich content features** — genres, directors, cast, keywords (TF-IDF), plot embeddings (`all-MiniLM-L6-v2`), language, runtime, and rating
- **Collaborative filtering** — Alternating Least Squares (ALS) trained on positive ratings (≥ 4.0) from the MovieLens 32M dataset
- **Personalised recommendations** — logged-in users get tailored picks based on watched history, favourite directors/actors, and genre preferences
- **Telegram bot integration** — linked accounts get `/trending` (top 10 by popularity) and `/discover` (personalised carousel with inline keyboard navigation and TMDB posters)
- **Full-stack web app** — responsive Next.js frontend featuring an interactive Taste Profile dashboard, smart movie tagging (e.g., Masterpiece, Golden Age), discover filters, and user authentication
- **RESTful API** — FastAPI backend with JWT authentication, Swagger docs, health checks, and database stats
- **Flexible data pipeline** — fetch any slice of TMDB's catalog by genre, language, country, date range, person, or any combination
- **Incremental ingestion** — only fetches/enriches/rates movies not already in the database
- **Preference-based fallback** — when no anchor movie is provided, ranks candidates using a Bayesian average of rating and popularity
- **Structured logging** — all pipeline output is written via `structlog`; Telegram bot logs to `logs/telegram_bot.log`

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           Next.js Frontend                             │
│  ┌──────────┐  ┌──────────────┐  ┌─────────┐  ┌────────────────────┐  │
│  │  Search   │  │  Discover    │  │  Movie  │  │  User Profile &    │  │
│  │  Bar      │  │  Filters     │  │  Detail │  │  Preferences       │  │
│  └──────────┘  └──────────────┘  └─────────┘  └────────────────────┘  │
└───────────────────────────┬─────────────────────────────────────────────┘
                            │ HTTP / JSON
┌───────────────────────────▼─────────────────────────────────────────────┐
│                          FastAPI Backend                                │
│  ┌──────────┐  ┌──────────────┐  ┌──────────┐  ┌──────────────────┐   │
│  │  /search  │  │  /recommend  │  │  /auth   │  │  /preferences    │   │
│  │  /movie   │  │  /personal   │  │  /login  │  │  /people/search  │   │
│  │  /genres  │  │  /db/stats   │  │  /me     │  │  /languages      │   │
│  └──────────┘  └──────────────┘  └──────────┘  └──────────────────┘   │
│                          │                                             │
│              ┌───────────▼──────────────┐                              │
│              │   HybridRecommender      │◄──────┐                     │
│              │  ┌────────┐ ┌─────────┐  │       │                     │
│              │  │Content │ │ Collab  │  │       │                     │
│              │  │ Model  │ │ Model   │  │       │                     │
│              │  └────────┘ └─────────┘  │       │                     │
│              └──────────────────────────┘       │ shared instance     │
│                                                  │                     │
│              ┌──────────────────────────┐       │                     │
│              │   Telegram Bot (polling) │───────┘                     │
│              │  /start · /trending      │                              │
│              │  /discover (carousel)    │                              │
│              └──────────────────────────┘                              │
└───────────────────────────┬─────────────────────────────────────────────┘
                            │ SQLAlchemy ORM
┌───────────────────────────▼─────────────────────────────────────────────┐
│                        SQLite Database                                  │
│  movies · genres · people · keywords · ratings · users · preferences    │
│  telegram_links                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 📁 Project Structure

```
movie-recommender/
│
├── config/
│   └── settings.py                # All constants: DB path, TMDB maps, date helpers
│
├── src/
│   ├── api/                       # FastAPI application
│   │   ├── routes/
│   │   │   ├── auth.py            # POST /auth/register, /auth/login, GET /auth/me
│   │   │   ├── movies.py          # GET /movie/{id}, /search, /genres, /db/stats
│   │   │   ├── recommend.py       # POST /recommend (anchor-based)
│   │   │   ├── preferences.py     # GET|PUT /preferences, /people/search, /languages
│   │   │   ├── personal.py        # POST /recommend/personal (user-tailored)
│   │   │   └── telegram.py        # GET /telegram/link, /telegram/status, DELETE /telegram/unlink
│   │   ├── auth.py                # JWT authentication & password hashing
│   │   ├── enricher.py            # DB → API response enrichment
│   │   ├── main.py                # FastAPI entry point + lifespan (starts bot)
│   │   └── schemas.py             # Pydantic request/response models
│   │
│   ├── models/                    # SQLAlchemy ORM layer
│   │   ├── base.py                # Declarative base + engine setup
│   │   ├── movie.py               # Movie, Genre, Person, Keyword, Rating, etc.
│   │   ├── user.py                # User, UserPreference, UserWatchedMovie
│   │   └── telegram.py            # TelegramLink (temporary link tokens)
│   │
│   ├── telegram/                  # Telegram bot (runs inside FastAPI process)
│   │   ├── __init__.py
│   │   └── bot.py                 # /start, /trending, /discover (carousel)
│   │
│   ├── pipeline/                  # Data ingestion from TMDB + MovieLens
│   │   ├── client.py              # Async TMDB API client (httpx + retry logic)
│   │   ├── fetcher.py             # Discover endpoint → new movie IDs
│   │   ├── enricher.py            # Detail + credits + keywords enrichment
│   │   ├── storage.py             # ORM-based persistence
│   │   └── ratings_ingestor.py    # MovieLens CSV → ratings table (incremental)
│   │
│   ├── ml/                        # Machine learning models
│   │   ├── feature_extractor.py   # DB → flat DataFrame
│   │   ├── feature_builder.py     # DataFrame → weighted sparse feature matrix
│   │   ├── collab_model.py        # ALS training on user-item interactions
│   │   ├── content_model.py       # L2-normalized content matrix
│   │   └── recommender.py         # HybridRecommender — blends all signals
│   │
│   └── utils/
│       └── logger.py              # structlog configuration
│
├── web/                           # Next.js 16 frontend
│   └── src/
│       ├── app/                   # App router pages (home, movie detail, auth, profile)
│       ├── components/            # React components (SearchBar, MovieCard, Navbar, etc.)
│       └── lib/                   # API client, types, auth context
│
├── prompts/
│   └── TMDB_FETCH_PARAMS_PROMPT.md    # LLM prompt for generating pipeline configs
│
├── data/                          # Runtime data (gitignored)
│   ├── movies.db                  # SQLite database
│   └── ml_artifacts/              # Trained model pickles
│
├── ml-32m/                        # MovieLens 32M dataset (gitignored)
├── logs/                          # Pipeline + Telegram bot logs (gitignored)
│   └── telegram_bot.log           # Telegram bot debug/error log
├── test/                          # API endpoint tests
│
├── run_pipeline.py                # Step 1 — Fetch, enrich, store, sync ratings
├── run_train.py                   # Step 2 — Extract features, train models
├── run_recommender.py             # Step 3 — Query the hybrid recommender (CLI)
├── run_full.py                    # Steps 1+2 combined
├── pyproject.toml                 # Python project configuration
└── .env                           # Environment variables (not committed)
```

---

## 🚀 Getting Started

### Prerequisites

| Requirement | Version | Notes |
|---|---|---|
| Python | ≥ 3.12 | |
| Node.js | ≥ 18 | For the Next.js frontend |
| [uv](https://docs.astral.sh/uv/) | latest | Recommended Python package manager |
| TMDB API token | — | [Get one here](https://www.themoviedb.org/settings/api) |
| MovieLens 32M | — | [Download](https://grouplens.org/datasets/movielens/32m/) |

### 1. Clone & install

```bash
git clone https://github.com/TechNas12/movie_recommender.git
cd movie_recommender

# Python dependencies
uv sync

# Frontend dependencies
cd web
npm install
cd ..
```

### 2. Configure environment

Create a `.env` file in the project root:

```env
TMDB_BEARER_TOKEN=your_tmdb_bearer_token_here
SECRET_KEY=your_jwt_secret_key

# Optional — Telegram Bot
TELEGRAM_BOT_TOKEN=your-telegram-bot-token
TELEGRAM_BOT_USERNAME=YourBotUsername
```

### 3. Download MovieLens 32M

Download and extract the [MovieLens 32M dataset](https://grouplens.org/datasets/movielens/32m/) into the `ml-32m/` directory:

```
ml-32m/
├── links.csv
├── movies.csv
├── ratings.csv
└── tags.csv
```

---

## 🔧 Usage

### Data Pipeline + Model Training

```bash
# Option A — Run everything (ingest + train)
python run_full.py

# Option B — Run each stage independently
python run_pipeline.py    # Step 1: Fetch, enrich, store, sync ratings
python run_train.py       # Step 2: Extract features, train models
```

#### Configuring the Data Pipeline

Edit the `FETCH_PARAMS` block at the top of `run_pipeline.py` to choose what movies to fetch:

```python
# Example: Top rated Korean thrillers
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

### Starting the API Server

```bash
uv run uvicorn src.api.main:app --reload
```

The API will be available at `http://localhost:8000` with interactive docs at [`/docs`](http://localhost:8000/docs).

> **Note:** The Telegram bot starts automatically inside the FastAPI process — no separate process needed. You will see `Telegram bot started (polling inside FastAPI process).` in the console.

### Starting the Web Frontend

```bash
cd web
npm run dev
```

The frontend will be available at `http://localhost:3000`.

### CLI Recommendations

```bash
python run_recommender.py
```

### Programmatic Usage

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

## 🌐 API Reference

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/auth/register` | Create a new user account |
| `POST` | `/auth/login` | Login and receive a JWT token |
| `GET` | `/auth/me` | Get current user profile |
| `PATCH` | `/auth/me` | Update avatar style / accent color |

### Movies & Search

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/movie/{movie_id}` | Full movie detail + similar movies |
| `GET` | `/search?query=...&n=10` | Search movies by title |
| `GET` | `/genres` | List all available genres |
| `GET` | `/db/stats` | Database statistics & model info |

### Recommendations

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/recommend` | Get recommendations by anchor movie and/or filters |
| `POST` | `/recommend/personal` | Get personalised recommendations (auth required) |

### User Preferences

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/preferences` | Get current user preferences (auth required) |
| `PUT` | `/preferences` | Update languages, genres, watched movies, favourites |
| `GET` | `/preferences/people/search` | Search directors/actors by name |
| `GET` | `/preferences/languages` | List all available languages |

### Telegram Integration

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/telegram/link` | Generate a one-time deep-link to connect Telegram (auth required) |
| `GET` | `/telegram/status` | Check if Telegram is connected (auth required) |
| `DELETE` | `/telegram/unlink` | Disconnect Telegram account (auth required) |

---

## 🤖 Telegram Bot

The Telegram bot runs embedded inside the FastAPI process (single `uvicorn` command). It shares the `HybridRecommender` instance directly — no HTTP overhead.

### Setup

1. Create a bot via [@BotFather](https://t.me/BotFather) on Telegram
2. Add the credentials to your `.env`:
   ```env
   TELEGRAM_BOT_TOKEN=your-token-from-botfather
   TELEGRAM_BOT_USERNAME=YourBotUsername
   ```
3. Start the API server — the bot starts automatically

### Commands

| Command | Description |
|---|---|
| `/start <token>` | Link your Telegram account (via deep-link from the web app's Profile → Integrations page) |
| `/trending` | Top 10 movies by TMDB popularity with ratings and web app links |
| `/discover` | Interactive carousel of 8 personalised movie recommendations with TMDB posters, inline keyboard navigation (⬅️ Prev / Next ➡️) |

### Account Linking Flow

```
User clicks "Connect Telegram" on web app
        │
        ▼
Backend generates a one-time token → deep-link: t.me/BotName?start=TOKEN
        │
        ▼
User opens link in Telegram → bot receives /start TOKEN
        │
        ▼
Bot validates token, links telegram_chat_id to user account
        │
        ▼
User can now use /discover for personalised recommendations
```

### Logging

The bot writes structured logs to two destinations:
- **Console** — `[TG] INFO` prefixed lines in the uvicorn terminal
- **File** — `logs/telegram_bot.log` (DEBUG level, includes full tracebacks)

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

## ⚙️ Configuration

### Pipeline Settings — `config/settings.py`

| Constant | Default | Description |
|---|---|---|
| `ENRICH_BATCH_SIZE` | 50 | Movies enriched per async batch |
| `ENRICH_CONCURRENCY` | 5 | Concurrent TMDB API requests |
| `FETCH_PAGE_SIZE` | 20 | Results per TMDB discover page |

### Feature Weights — `src/ml/feature_builder.py`

| Feature | Weight |
|---|---|
| Director | 4.0 |
| Genre | 3.0 |
| Cast | 3.0 |
| Language | 2.0 |
| Text (embeddings) | 2.0 |
| Keywords (TF-IDF) | 1.5 |
| Numerical | 1.0 |

### Hybrid Blend — `src/ml/recommender.py`

| Model | Weight |
|---|---|
| Collaborative | 0.6 |
| Content | 0.4 |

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
| `users` | — | Registered user accounts (username, email, hashed password) |
| `user_preferences` | — | Language, genre, and content preferences per user |
| `user_watched_movies` | — | User watch history with ratings |
| `user_favourite_people` | — | Favourite directors and actors per user |

### Association Tables

`movie_genres`, `movie_cast`, `movie_directors`, `movie_keywords`, `movie_countries` — all many-to-many links with composite primary keys.

---

## 📦 Tech Stack

### Backend (Python)

| Package | Purpose |
|---|---|
| `fastapi` | REST API framework |
| `uvicorn` | ASGI server |
| `sqlalchemy` | ORM and database management |
| `httpx[http2]` | Async HTTP client for TMDB API |
| `implicit` | ALS collaborative filtering |
| `scikit-learn` | TF-IDF, cosine similarity, normalization |
| `sentence-transformers` | Plot/tagline semantic embeddings |
| `pandas` / `numpy` | Data manipulation |
| `pydantic` / `pydantic-settings` | Settings and schema validation |
| `python-jose` | JWT token handling |
| `passlib[bcrypt]` | Password hashing |
| `structlog` | Structured logging |
| `python-dotenv` | Environment variable loading |
| `python-telegram-bot` | Telegram Bot API (polling + inline keyboards) |

### Frontend (TypeScript)

| Package | Purpose |
|---|---|
| `next` (v16) | React framework with App Router |
| `react` (v19) | UI library |
| `tailwindcss` (v4) | Utility-first CSS |
| `typescript` | Type safety |

---

## 📄 License

This project is for personal/educational use.

Movie data is sourced from [TMDB](https://www.themoviedb.org/). Ratings data is from [MovieLens 32M](https://grouplens.org/datasets/movielens/32m/) by GroupLens Research.

> This product uses the TMDB API but is not endorsed or certified by TMDB.
