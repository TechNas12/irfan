<p align="center">
  <img src="https://img.shields.io/badge/python-3.12+-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/scikit--learn-F7931E?style=for-the-badge&logo=scikit-learn&logoColor=white" alt="scikit-learn" />
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/Azure-0078D4?style=for-the-badge&logo=microsoftazure&logoColor=white" alt="Azure" />
</p>

<h1 align="center">Irfan</h1>

<p align="center">
  <strong>Movie recommendations built from your own taste</strong><br/>
  A full-stack hybrid recommender: collaborative filtering on 32M MovieLens ratings, content similarity on a TMDB catalogue you grow from the app,<br/>
  a Taste Builder for personal picks, and an admin console to ingest data, train, evaluate and ship model versions.
</p>

<p align="center">
  <img src="docs/screenshots/home.png" alt="Irfan home page" width="900" />
</p>

---

## Contents

- [Feature tour](#-feature-tour)
  - [Home and the method](#home-and-the-method)
  - [Browse and search](#browse-and-search)
  - [Movie detail and "more like this"](#movie-detail-and-more-like-this)
  - [Accounts](#accounts)
  - [Taste Builder](#taste-builder)
  - [Your picks](#your-picks)
  - [Database insights](#database-insights)
  - [Settings and bot connector](#settings-and-bot-connector)
  - [Admin console](#-admin-console)
  - [REST API docs](#rest-api-docs)
- [Architecture](#-architecture)
- [How the hybrid recommender works](#-how-the-hybrid-recommender-works)
- [Model registry and offline evaluation](#-model-registry-and-offline-evaluation)
- [Getting started](#-getting-started)
- [Usage](#-usage)
- [API reference](#-api-reference)
- [Deployment](#-deployment)
- [Testing](#-testing)
- [Configuration](#-configuration)
- [Database schema](#-database-schema)
- [Project structure](#-project-structure)
- [Tech stack](#-tech-stack)
- [License](#-license)

---

## 🎬 Feature tour

All screenshots were taken from the running app (`http://localhost:3000`), with the local database and the active model version.

### Home and the method

The landing page explains the product in one line, shows a live "Picks for you" preview, and walks through how a film is scored: viewer ratings, plot embeddings and credits, plus your own taste.

<p align="center">
  <img src="docs/screenshots/home-method.png" alt="How Irfan scores a film" width="900" />
</p>

### Browse and search

Search the catalogue by title with instant results. You can also narrow the catalogue by genre, language and year range, or scroll through curated rows such as *New this season*.

| Catalogue filters | Instant search |
|---|---|
| ![Browse page](docs/screenshots/browse.png) | ![Search results](docs/screenshots/search.png) |

<p align="center">
  <img src="docs/screenshots/browse-rows.png" alt="Curated rows on the browse page" width="900" />
</p>

### Movie detail and "more like this"

Every film has a page with its poster, rating, synopsis, director, cast, runtime, language, genres and plot keywords. Below that is a **More like …** row from the hybrid recommender. Similar films are close in plot, genre and cast, and are liked by the same viewers. Cards carry quality tags such as *Masterpiece* and *Acclaimed*.

| Detail | Similar films |
|---|---|
| ![Movie detail](docs/screenshots/movie-detail.png) | ![More like Inception](docs/screenshots/movie-similar.png) |

### Accounts

Sign up and sign in use email and password (bcrypt hashing, JWT sessions).

<p align="center">
  <img src="docs/screenshots/auth.png" alt="Sign in" width="900" />
</p>

### Taste Builder

Build a profile in a few minutes:

- **Film rater**: search for films or rate popular ones (this week, this month, all time). Rate at least 5 to save. Low ratings push your profile away from a film.
- **Genre picker** and **language picker**, with catalogue counts per language.
- **People picker**: search for directors and actors, or pick from popular people with photos.

| Languages, genres and films | Popular films to rate |
|---|---|
| ![Taste Builder](docs/screenshots/preferences.png) | ![Taste Builder, continued](docs/screenshots/preferences-more.png) |

### Your picks

**Your picks** ranks the whole catalogue for the signed-in user. Their rated films, favourite directors and actors, genres and languages feed `recommend_for_user`. A filter bar narrows the results by title or keyword, genre, keyword tag, language and year.

<p align="center">
  <img src="docs/screenshots/discover.png" alt="Discover" width="900" />
</p>

### Database insights

A live view of what the recommender knows: films, genres, keywords, people, countries and collections, database metadata, and the language mix. A **Working** tab explains how the engine works.

| Core statistics | Language distribution |
|---|---|
| ![Database insights](docs/screenshots/database.png) | ![Database insights, continued](docs/screenshots/database-more.png) |

### Settings and bot connector

Choose an avatar style and accent colour for your profile. The bot connector (Telegram and Discord daily picks) is a preview of an upcoming feature.

| Settings | Bot connector (coming soon) |
|---|---|
| ![Settings](docs/screenshots/settings.png) | ![Bot connector](docs/screenshots/bot-connector.png) |

---

## 🛠️ Admin console

Admins (see [`make_admin.py`](make_admin.py) or `ADMIN_BOOTSTRAP_EMAIL`) get an `/admin` area for running the whole system without a terminal.

### Overview

Catalogue and rating counts, the live model (version, matrix sizes, blend), data coverage, and environment checks for the TMDB token, training dependencies, MovieLens ratings and the job runner.

<p align="center">
  <img src="docs/screenshots/admin.png" alt="Admin overview" width="900" />
</p>

### Access

List users, and grant or revoke admin rights.

<p align="center">
  <img src="docs/screenshots/admin-access.png" alt="Admin access" width="900" />
</p>

### Ingestion

Pull new films from TMDB with *recipes*. Mix industries (Hollywood, Bollywood, Tollywood, Korean and more), languages, countries, people, studios and genres. Expand people and keywords, preview the matches, and save presets. Then run the ingest, or backfill posters and vote counts, as a tracked background job.

<p align="center">
  <img src="docs/screenshots/admin-ingestion.png" alt="Admin ingestion" width="900" />
</p>

### Models: registry and evaluation

Train a new version with your own content weights, ALS settings and hybrid blend. Compare any two versions metric by metric, and evaluate any version offline.

| Train and compare | Versions with offline metrics |
|---|---|
| ![Admin models](docs/screenshots/admin-models.png) | ![Admin models, continued](docs/screenshots/admin-models-more.png) |

### Embedding map

A 2-D projection of the content and collaborative embedding spaces. Click a film to see its nearest neighbours.

<p align="center">
  <img src="docs/screenshots/admin-embeddings.png" alt="Embedding map" width="900" />
</p>

### Knowledge graph

An interactive force-directed graph with views for the schema, actors, directors, crew, studios, genres, languages, countries, keywords and collections. Filter by language, genre and year, search for any node, and click a node to see its films and connections.

<p align="center">
  <img src="docs/screenshots/admin-graph.png" alt="Knowledge graph" width="900" />
</p>

### Production

The version serving now, promote and rollback, model import and export (zip), database snapshots with restore, health checks, and job history.

<p align="center">
  <img src="docs/screenshots/admin-production.png" alt="Production" width="900" />
</p>

### REST API docs

FastAPI serves interactive Swagger docs at `http://localhost:8000/docs`.

<p align="center">
  <img src="docs/screenshots/api-docs.png" alt="Swagger docs" width="900" />
</p>

### Mobile

The whole site is responsive.

<p align="center">
  <img src="docs/screenshots/home-mobile.png" alt="Mobile home page" width="300" />
</p>

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                        Next.js 16 frontend (web/)                             │
│  Home · Browse · Movie detail · Auth · Profile (picks, Taste Builder,         │
│  Discover, Database, Settings) · Admin (overview, access, ingestion, models,  │
│  embeddings, graph, production)                                               │
└──────────────────────────────────┬───────────────────────────────────────────┘
                                   │ HTTP / JSON (JWT)
┌──────────────────────────────────▼───────────────────────────────────────────┐
│                          FastAPI backend (src/api)                            │
│  /auth  /movie  /search  /genres  /movies/popular  /db/stats                  │
│  /recommend  /recommend/personal  /preferences/*                              │
│  /admin/*  (users, jobs, system, snapshots, data, graph, embeddings,          │
│             ingest, models)                                                   │
│                                                                               │
│   ┌──────────────────────┐   ┌──────────────────┐   ┌──────────────────────┐  │
│   │  HybridRecommender   │   │  Model registry  │   │  Background jobs     │  │
│   │  content + ALS +     │◀──│  versions/ +     │   │  ingest · train ·    │  │
│   │  taste boosts        │   │  active.json     │   │  evaluate · backfill │  │
│   └──────────────────────┘   └──────────────────┘   └──────────────────────┘  │
└──────────────────────────────────┬───────────────────────────────────────────┘
                                   │ SQLAlchemy ORM
┌──────────────────────────────────▼───────────────────────────────────────────┐
│  SQLite: movies · genres · people · keywords · collections · ratings ·        │
│          users · preferences · watched · favourite people · admin tables      │
└──────────────────────────────────────────────────────────────────────────────┘
        ▲                                            ▲
        │ TMDB API (async httpx)                     │ MovieLens 32M CSV
        └──────────── data pipeline (src/pipeline) ──┘
```

---

## 🧠 How the hybrid recommender works

```
                    ┌──────────────────┐
                    │ Anchor movie or  │
                    │ user taste       │
                    └────────┬─────────┘
              ┌──────────────┴──────────────┐
              ▼                             ▼
   ┌─────────────────────┐      ┌────────────────────────┐
   │  Content similarity │      │  Collab similarity     │
   │  (sparse dot prod)  │      │  (ALS cosine)          │
   │  weight: 0.6        │      │  weight: 0.4           │
   └──────────┬──────────┘      └───────────┬────────────┘
              └──────────────┬──────────────┘
                             ▼
                    ┌──────────────────┐
                    │  Blended score   │──→ + filters (genre, language, year)
                    └────────┬─────────┘    + favourite people / genre boosts
                             ▼              + Bayesian quality nudge
                    ┌──────────────────┐
                    │   Top-N results  │
                    └──────────────────┘
```

| Signal | What it captures | Source |
|---|---|---|
| **Collaborative** | "Users who liked X also liked Y" | ALS (`implicit`) on positive MovieLens 32M ratings (≥ 4.0) |
| **Content** | Genre, director, cast, keywords, plot meaning, language, numbers | Weighted sparse matrix: TF-IDF + `all-MiniLM-L6-v2` sentence embeddings |
| **Taste** | Favourite people (+0.15 each), preferred genres (+0.10 each), rated films | The user's preferences |
| **Quality** | Bayesian average of TMDB rating and vote count | Used alone when there is no anchor, as a nudge otherwise |

The collaborative share was set to **0.4** with the evaluation grid below. That keeps franchise recall at content-only level and multiplies item-to-item hit rate by more than four. At 0.6 and above, catalogue coverage collapses onto the few films MovieLens covers.

---

## 📊 Model registry and offline evaluation

### Registry (`src/ml/registry.py`)

```
ARTIFACTS_ROOT/
    versions/<version_id>/*.pkl + meta.json
    active.json        {"version": "<version_id>", "activated_at": ...}
```

Every training run produces a new version. Versions can be promoted, rolled back, renamed, deleted, exported and imported, from the admin console or the `/admin/models` API. On first start, the artifacts in `data/ml_artifacts` are imported as `v0-baseline`.

### Evaluation (`run_evaluate.py`, `src/ml/evaluation/`)

```bash
python run_evaluate.py                                  # all protocols, 2000 test users
python run_evaluate.py --max-users 500 --label baseline
python run_evaluate.py --compare data/eval_reports/<old>.json
python run_evaluate.py --protocols collection,filters
```

The ALS model is retrained in memory on the train split only, so held-out ratings never leak into the scores. Reports (JSON and Markdown) go to `data/eval_reports/`.

| Protocol | Question it answers |
|---|---|
| `personalised` | Leave-one-out: does `recommend_for_user` rank the held-out film? |
| `item_to_item` | From one liked film, do we find another liked film? |
| `collab_weight_grid` | Which content/collab blend works best? |
| `collection` | From one film in a TMDB collection, do we find the rest of the franchise? |
| `filters` | Do results respect genre, language and year constraints? |

**Metrics:** hit rate, precision, recall and NDCG at k, MRR, catalogue coverage, intra-list diversity, novelty, popularity bias, constraint satisfaction, empty rate, and p50 latency. Random and popularity baselines are included.

Sample from the latest report (500 test users, k = 10):

| Protocol | Variant | HR@10 | NDCG@10 |
|---|---|---|---|
| Personalised | popularity baseline | 0.018 | 0.006 |
| Personalised | `recommend_for_user` | **0.486** | **0.299** |
| Item-to-item | content only | 0.072 | 0.048 |
| Item-to-item | hybrid | **0.320** | **0.197** |
| Collection | hybrid | **0.817** | **0.711** |

---

## 🚀 Getting started

### Prerequisites

| Requirement | Version | Notes |
|---|---|---|
| Python | ≥ 3.12 | |
| Node.js | ≥ 18 | For the Next.js frontend |
| [uv](https://docs.astral.sh/uv/) | latest | Python package manager |
| TMDB API token | — | [Get one here](https://www.themoviedb.org/settings/api) |
| MovieLens 32M | — | [Download](https://grouplens.org/datasets/movielens/32m/) |

### 1. Clone and install

```bash
git clone https://github.com/TechNas12/movie_recommender.git
cd movie_recommender

uv sync                       # Python dependencies
cd web && npm install && cd ..  # frontend dependencies
```

### 2. Configure the environment

```bash
cp .env.example .env
```

| Variable | Purpose |
|---|---|
| `TMDB_BEARER_TOKEN` | TMDB API read token (required for the pipeline and ingestion) |
| `SECRET_KEY` | JWT signing key. Set it to a long random string outside local development. |
| `ADMIN_BOOTSTRAP_EMAIL` | Optional. The user with this email becomes an admin. |
| `DATABASE_PATH`, `ARTIFACTS_ROOT`, `BACKUP_DIR` | Optional storage locations (defaults are under `data/`) |
| `CORS_ORIGINS` | Optional. Comma-separated allowed origins (default `*`). |
| `NEXT_PUBLIC_API_URL` | Frontend only. API base URL (default `http://localhost:8000`). |

### 3. Download MovieLens 32M

Extract the [MovieLens 32M dataset](https://grouplens.org/datasets/movielens/32m/) into `ml-32m/` (`links.csv`, `movies.csv`, `ratings.csv`, `tags.csv`).

### 4. Build the data and models

```bash
python run_full.py           # fetch + enrich + store + sync ratings, then train
# or step by step
python run_pipeline.py       # Step 1: data pipeline
python run_train.py          # Step 2: features + models
```

### 5. Run the app

```bash
uv run uvicorn src.api.main:app --reload --port 8000   # API + Swagger at /docs
npm --prefix web run dev                               # web app at http://localhost:3000
```

### 6. Make yourself an admin

Register in the app, then:

```bash
uv run python make_admin.py you@example.com
```

---

## 🔧 Usage

### Configuring the data pipeline

Edit `FETCH_PARAMS` at the top of `run_pipeline.py`, or use **Admin → Ingestion** in the app:

```python
# Example: top-rated Korean thrillers
FETCH_PARAMS = {
    "with_original_language": "ko",
    "with_genres":            53,
    "vote_average.gte":       7.5,
    "vote_count.gte":         200,
    "sort_by":                "vote_average.desc",
}
FETCH_COUNT = 200
```

> **Tip:** `prompts/TMDB_FETCH_PARAMS_PROMPT.md` turns natural-language requests into fetch configs.

Helper scripts: `backfill_posters.py`, `backfill_vote_counts.py`, `stats.py`, `run_recommender.py` (CLI queries).

### Programmatic use

```python
from src.ml.recommender import HybridRecommender

rec = HybridRecommender()
rec.recommend(anchor_movie_id=27205, n=10)                          # like Inception
rec.recommend(filters={"language": "ko", "year_from": 2000}, n=10)  # filters only
rec.recommend(anchor_movie_id=157336,                               # Interstellar + genre
              filters={"genres": ["Science Fiction"]}, n=10)
```

Each result is `{"movie_id": int, "score": float, "source": "hybrid" | "collaborative" | "content" | "preference"}`.

---

## 🌐 API reference

Interactive docs: `http://localhost:8000/docs`.

### Auth

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/auth/register` | Create an account |
| `POST` | `/auth/login` | Log in and receive a JWT |
| `GET` | `/auth/me` | Current user |
| `PATCH` | `/auth/me` | Update avatar style and accent colour |

### Movies and search

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/movie/{movie_id}` | Full detail and similar films |
| `GET` | `/search?query=…&n=10` | Title search |
| `GET` | `/genres` | All genres |
| `GET` | `/movies/popular` | Popular films (Taste Builder) |
| `GET` | `/db/stats` | Database and model statistics |

### Recommendations

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/recommend` | By anchor movie and/or filters |
| `POST` | `/recommend/personal` | Personalised picks (auth) |

### Preferences (auth)

| Method | Endpoint | Description |
|---|---|---|
| `GET` / `PUT` | `/preferences` | Languages, genres, rated films, favourite people |
| `GET` | `/preferences/people/search` | Search directors and actors |
| `GET` | `/preferences/people/popular` | Popular people with photos |
| `GET` | `/preferences/languages` | Available languages |
| `GET` | `/preferences/languages/stats` | Film counts per language |

### Admin (admin only)

| Area | Endpoints |
|---|---|
| Users | `GET /admin/users`, `PATCH /admin/users/{id}` |
| Jobs | `GET /admin/jobs`, `GET /admin/jobs/{id}`, `POST /admin/jobs/{id}/cancel` |
| System and data | `GET /admin/system`, `GET /admin/data/{table}` |
| Snapshots | `GET/POST /admin/db/snapshots`, `DELETE /admin/db/snapshots/{name}`, `POST …/{name}/restore` |
| Graph | `GET /admin/graph/views`, `/schema`, `/network`, `/ego`, `/search` |
| Embeddings | `GET /admin/embeddings/options`, `/spaces`, `/projection`, `/neighbours` |
| Ingestion | `GET /admin/ingest/options`, `POST /expand`, `POST /preview`, `GET /lookup/{kind}`, `POST /run`, `POST /backfill`, `GET/PUT /presets`, `DELETE /presets/{id}` |
| Models | `GET /admin/models`, `POST /train`, `POST /evaluate`, `GET /eval-reports[/{name}]`, `GET/PATCH/DELETE /{version}`, `POST /{version}/promote`, `POST /rollback`, `GET /{version}/export`, `POST /import` |

---

## ☁️ Deployment

A production stack for one VM ships with the repo:

```
caddy :80/:443 (automatic HTTPS) ─┬─ /api/* → api:8000 (FastAPI + models)
                                  └─ /*     → web:3000 (Next.js)
volume appdata: movies.db, model registry, backups
```

```bash
cp deploy/.env.prod.example .env   # set DOMAIN, SECRET_KEY, TMDB_BEARER_TOKEN, ...
docker compose up -d --build
```

See **[DEPLOY_AZURE.md](DEPLOY_AZURE.md)** for a step-by-step Azure guide: a free-tier VM with `deploy/vm-setup.sh`, or App Service.

---

## 🧪 Testing

```bash
uv run pytest
```

| Suite | Covers |
|---|---|
| `test/test_endpoints.py` | Public API endpoints |
| `test/test_admin.py` | Admin access, registry import/export/promote/rollback, jobs, ingestion presets, graph, embeddings, snapshots, MovieLens ingest |
| `test/test_eval_metrics.py` | Ranking and diversity metrics |

---

## ⚙️ Configuration

### Feature weights: `src/ml/feature_builder.py`

| Feature | Weight |
|---|---|
| Director | 4.0 |
| Genre | 3.0 |
| Cast | 3.0 |
| Language | 2.0 |
| Text (embeddings) | 2.0 |
| Keywords (TF-IDF) | 1.5 |
| Numerical | 1.0 |

### Blend and boosts: `src/ml/recommender.py`

| Constant | Value | Meaning |
|---|---|---|
| `COLLAB_WEIGHT` | 0.4 | Collaborative share (content gets 0.6) |
| `PREF_WEIGHT` | 0.05 | Quality nudge when filters are set |
| `PEOPLE_BOOST` | 0.15 | Per favourite actor or director in the film |
| `GENRE_BOOST` | 0.10 | Per preferred genre |
| `NEUTRAL_RATING` | 5.5 | Ratings below this push the profile away |

### Pipeline: `config/settings.py`

| Constant | Default | Description |
|---|---|---|
| `ENRICH_BATCH_SIZE` | 50 | Films enriched per async batch |
| `ENRICH_CONCURRENCY` | 5 | Concurrent TMDB requests |
| `FETCH_PAGE_SIZE` | 20 | Results per TMDB discover page |

---

## 🗃️ Database schema

SQLite at `data/movies.db`, managed with the SQLAlchemy ORM.

| Table | Description |
|---|---|
| `movies` | Title, release date, rating, vote count, popularity, runtime, language, overview, tagline, poster |
| `genres`, `people`, `keywords`, `collections`, `countries`, `companies`, `languages` | Lookup entities |
| `movie_genres`, `movie_cast`, `movie_directors`, `movie_crew`, `movie_keywords`, `movie_countries`, `movie_companies`, `movie_spoken_languages` | Many-to-many links |
| `ratings` | MovieLens user ratings |
| `users` | Accounts (hashed password, admin flag, avatar settings) |
| `user_preferences`, `user_watched_movies`, `user_favourite_people` | Taste profile |
| `admin_jobs`, `ingestion_presets` | Background jobs and saved ingestion queries |

---

## 📁 Project structure

```
├── config/settings.py            # Paths, TMDB maps, storage env vars
├── src/
│   ├── api/                      # FastAPI app
│   │   ├── routes/               # auth, movies, recommend, personal, preferences,
│   │   │                         # admin_core, admin_ingest, admin_models
│   │   ├── auth.py               # JWT + bcrypt
│   │   ├── enricher.py           # DB → response enrichment
│   │   ├── tmdb_live.py          # Live TMDB lookups
│   │   ├── main.py               # Entry point + lifespan
│   │   └── schemas.py            # Pydantic models
│   ├── admin/                    # Access, ingest, jobs, models, graph, embeddings
│   ├── models/                   # SQLAlchemy ORM (movie, user, preference, admin)
│   ├── pipeline/                 # TMDB client, fetcher, enricher, storage, ratings
│   ├── ml/
│   │   ├── feature_extractor.py  # DB → DataFrame
│   │   ├── feature_builder.py    # Weighted sparse feature matrix
│   │   ├── content_model.py      # Content similarity
│   │   ├── collab_model.py       # ALS
│   │   ├── recommender.py        # HybridRecommender
│   │   ├── registry.py           # Versioned model registry
│   │   ├── catalog.py
│   │   └── evaluation/           # metrics, protocols, splits, baselines, runner, report
│   └── utils/logger.py           # structlog
├── web/                          # Next.js 16 frontend
│   └── src/
│       ├── app/                  # /, /browse, /movie/[id], /auth, /profile/*, /admin/*
│       ├── components/           # MovieCard, Carousel, SearchBar, taste/*, admin/*
│       └── lib/                  # API client, types, auth context
├── test/                         # pytest suites
├── deploy/                       # Caddyfile, VM setup, prod env example
├── docs/screenshots/             # Images used in this README
├── run_pipeline.py · run_train.py · run_full.py · run_evaluate.py · run_recommender.py
├── make_admin.py · backfill_posters.py · backfill_vote_counts.py · stats.py
├── Dockerfile · docker-compose.yml · DEPLOY_AZURE.md
└── pyproject.toml
```

---

## 📦 Tech stack

**Backend:** FastAPI · Uvicorn · SQLAlchemy · httpx (HTTP/2) · implicit (ALS) · scikit-learn · sentence-transformers · pandas · NumPy · Pydantic · python-jose · bcrypt · structlog

**Frontend:** Next.js 16 · React 19 · Tailwind CSS 4 · TypeScript

**Ops:** Docker · Docker Compose · Caddy · Azure

---

## 📄 License

This project is for personal and educational use.

Movie data and posters come from [TMDB](https://www.themoviedb.org/). Ratings come from [MovieLens 32M](https://grouplens.org/datasets/movielens/32m/) by GroupLens Research.

> This product uses the TMDB API but is not endorsed or certified by TMDB.
