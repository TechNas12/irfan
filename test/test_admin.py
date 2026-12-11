"""
Admin console: access control, model registry (promote / rollback / delete /
import / export), job runner, ingestion recipes and graph endpoints.

Runs against a synthetic database and tiny model artifacts in a temp folder
(see conftest.py); no TMDB calls, no sentence-transformers.
"""
import io
import random
import time

import joblib
import numpy as np
import pytest
from scipy.sparse import csr_matrix
from sklearn.preprocessing import normalize

from test.conftest import TEST_TMP


@pytest.fixture(scope="module")
def client():
    from config import settings
    from src.models import (SessionLocal, ensure_columns, Movie, Genre, Person, Company, Rating,
                            MovieGenre, MovieCast, MovieDirector, MovieCompany, MovieCrew)
    ensure_columns()
    rng = random.Random(1)
    s = SessionLocal()
    genres = [Genre(name=n) for n in ["Drama", "Action", "Comedy", "Romance"]]
    people = [Person(name=f"Person {i}", tmdb_id=1000 + i) for i in range(12)]
    companies = [Company(name=f"Studio {i}", tmdb_id=500 + i) for i in range(3)]
    s.add_all(genres + people + companies)
    s.flush()
    for mid in range(1, 41):
        s.add(Movie(id=mid, title=f"Film {mid}", release_date=f"{1990 + mid % 30}-01-01",
                    vote_average=6 + mid % 4, vote_count=100 + mid, popularity=float(mid),
                    original_language=["hi", "en", "ta"][mid % 3]))
        s.flush()
        for g in rng.sample(genres, 2):
            s.add(MovieGenre(movie_id=mid, genre_id=g.id))
        for order, p in enumerate(rng.sample(people[:8], 3)):
            s.add(MovieCast(movie_id=mid, person_id=p.id, cast_order=order))
        s.add(MovieDirector(movie_id=mid, person_id=people[8 + mid % 2].id))
        s.add(MovieCrew(movie_id=mid, person_id=people[10 + mid % 2].id, job="Editor", department="Editing"))
        s.add(MovieCompany(movie_id=mid, company_id=companies[mid % 3].id))
    for uid in range(1, 61):
        for mid in rng.sample(range(1, 41), 8):
            s.add(Rating(movie_id=mid, user_id=uid, rating=rng.choice([3.0, 4.0, 4.5, 5.0])))
    s.commit()
    s.close()

    # tiny baseline artifacts, as if built into the image
    base = TEST_TMP / "baseline"
    settings.BASELINE_ARTIFACTS_DIR = base
    base.mkdir()
    ids = np.arange(1, 41)
    joblib.dump(normalize(csr_matrix(np.random.default_rng(0).random((40, 16)))), base / "content_matrix.pkl")
    joblib.dump(ids, base / "content_movie_ids.pkl")
    from src.ml.collab_model import build_interaction_matrix, train_collab_model
    matrix, collab_ids, *_ = build_interaction_matrix()
    joblib.dump(train_collab_model(matrix, show_progress=False, factors=8, iterations=3), base / "als_model.pkl")
    joblib.dump(collab_ids, base / "collab_movie_ids.pkl")

    from fastapi.testclient import TestClient
    from src.api.main import app
    with TestClient(app) as c:
        yield c


def _token(client, email, username):
    client.post("/auth/register", json={"username": username, "email": email, "password": "password123"})
    r = client.post("/auth/login", data={"username": email, "password": "password123"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="module")
def admin(client):
    h = _token(client, "boss@example.com", "boss")
    from src.admin.access import bootstrap_admin
    bootstrap_admin()          # the user registered after startup
    return h


@pytest.fixture(scope="module")
def user(client):
    return _token(client, "pleb@example.com", "pleb")


# ── Access ───────────────────────────────────────────────────────────
def test_admin_routes_need_login(client):
    assert client.get("/admin/system").status_code == 401


def test_non_admin_is_forbidden(client, user):
    for path in ["/admin/system", "/admin/models", "/admin/graph/schema", "/admin/ingest/options", "/admin/users"]:
        assert client.get(path, headers=user).status_code == 403, path


def test_bootstrap_and_me(client, admin, user):
    assert client.get("/auth/me", headers=admin).json()["is_admin"] is True
    assert client.get("/auth/me", headers=user).json()["is_admin"] is False
    assert client.get("/admin/system", headers=admin).status_code == 200


def test_manage_admins(client, admin, user):
    users = client.get("/admin/users", headers=admin).json()
    me = next(u for u in users if u["email"] == "boss@example.com")
    other = next(u for u in users if u["email"] == "pleb@example.com")
    assert client.patch(f"/admin/users/{me['id']}", json={"is_admin": False}, headers=admin).status_code == 400
    assert client.patch(f"/admin/users/{other['id']}", json={"is_admin": True}, headers=admin).json()["is_admin"]
    assert client.get("/admin/system", headers=user).status_code == 200
    client.patch(f"/admin/users/{other['id']}", json={"is_admin": False}, headers=admin)
    assert client.get("/admin/system", headers=user).status_code == 403


# ── Registry / production ────────────────────────────────────────────
def test_baseline_registered_and_served(client, admin):
    body = client.get("/admin/models", headers=admin).json()
    assert body["active"] == "v0-baseline"
    assert client.get("/health").json()["model_version"] == "v0-baseline"


def test_export_import_promote_rollback_delete(client, admin):
    r = client.get("/admin/models/v0-baseline/export", headers=admin)
    assert r.status_code == 200 and r.headers["content-type"] == "application/zip"
    up = client.post("/admin/models/import", headers=admin,
                     files={"file": ("v.zip", io.BytesIO(r.content), "application/zip")}, data={"label": "copy"})
    vid = up.json()["version"]

    assert client.delete("/admin/models/v0-baseline", headers=admin).status_code == 400   # active
    p = client.post(f"/admin/models/{vid}/promote", headers=admin)
    assert p.status_code == 200, p.text
    assert client.get("/health").json()["model_version"] == vid
    assert client.post("/recommend", json={"movie_id": 5, "n": 5}).status_code == 200

    rb = client.post("/admin/models/rollback", headers=admin)
    assert rb.json()["version"] == "v0-baseline"
    assert client.delete(f"/admin/models/{vid}", headers=admin).json()["ok"]


def test_import_rejects_bad_zip(client, admin):
    r = client.post("/admin/models/import", headers=admin,
                    files={"file": ("x.zip", io.BytesIO(b"not a zip"), "application/zip")})
    assert r.status_code == 400


def test_invalid_version_id(client, admin):
    assert client.post("/admin/models/..%2F..%2Fx/promote", headers=admin).status_code in (400, 404)


# ── Jobs ─────────────────────────────────────────────────────────────
def test_job_runner_logs_and_cancel(client, admin):
    from src.admin import jobs

    @jobs.handler("test-sleep")
    def _sleep(ctx, params):
        ctx.log("hello from job")
        for i in range(50):
            ctx.check_cancel()
            ctx.set_progress(i / 50)
            time.sleep(0.02)
        return {"ok": True}

    jid = jobs.submit("test-sleep", {}, None, "t")
    assert jobs.wait_idle(10)
    job = client.get(f"/admin/jobs/{jid}", headers=admin).json()
    assert job["status"] == "succeeded" and "hello from job" in job["log"] and job["result"] == {"ok": True}

    jid = jobs.submit("test-sleep", {}, None, "t2")
    time.sleep(0.1)
    assert client.post(f"/admin/jobs/{jid}/cancel", headers=admin).status_code == 200
    assert jobs.wait_idle(10)
    assert client.get(f"/admin/jobs/{jid}", headers=admin).json()["status"] == "cancelled"


# ── Ingestion recipes ────────────────────────────────────────────────
def test_expand_recipe(client, admin):
    recipe = {"name": "Mix", "industries": ["bollywood", "kollywood"], "languages": ["ko"],
              "genres": [28, 35], "genre_mode": "all", "cast": [{"id": 35742, "name": "X"}],
              "companies": [{"id": 1569}], "year_from": 2000, "year_to": 2010, "min_votes": 50, "count": 30}
    qs = client.post("/admin/ingest/expand", json={"recipes": [recipe]}, headers=admin).json()
    assert len(qs) == 3
    bolly = qs[0]["params"]
    assert bolly["with_original_language"] == "hi" and bolly["with_origin_country"] == "IN"
    assert bolly["with_genres"] == "28,35" and bolly["with_cast"] == "35742"
    assert bolly["with_companies"] == "1569" and bolly["primary_release_date.gte"] == "2000-01-01"
    assert bolly["vote_count.gte"] == 50 and qs[0]["count"] == 30
    assert "with_origin_country" not in qs[1]["params"]
    assert qs[2]["params"]["with_original_language"] == "ko"


def test_presets_roundtrip(client, admin):
    client.put("/admin/ingest/presets", json={"name": "Desi", "recipes": [{"industries": ["bollywood"]}]}, headers=admin)
    presets = client.get("/admin/ingest/presets", headers=admin).json()
    p = next(p for p in presets if p["name"] == "Desi")
    assert p["recipes"][0]["industries"] == ["bollywood"]
    assert client.delete(f"/admin/ingest/presets/{p['id']}", headers=admin).json()["ok"]


# ── Graph and data browser ───────────────────────────────────────────
@pytest.mark.parametrize("view", ["actor", "director", "crew", "company", "studio_director", "genre",
                                  "language", "keyword", "collection", "country"])
def test_graph_views(client, admin, view):
    r = client.get(f"/admin/graph/network?view={view}&limit=10", headers=admin)
    assert r.status_code == 200, r.text
    g = r.json()
    ids = {n["id"] for n in g["nodes"]}
    assert all(e["source"] in ids and e["target"] in ids for e in g["edges"])


def test_graph_caps_nodes(client, admin):
    g = client.get("/admin/graph/network?view=actor&limit=5", headers=admin).json()
    assert len(g["nodes"]) <= 5


def test_graph_filters_and_ego(client, admin):
    g = client.get("/admin/graph/network?view=actor&language=hi&genre=Drama", headers=admin).json()
    assert g["filters"]["language"] == "hi"
    ego = client.get("/admin/graph/ego?type=movie&ref=3", headers=admin).json()
    groups = {n["group"] for n in ego["nodes"]}
    assert {"movie", "actor", "director", "crew", "company", "genre"} <= groups
    person = client.get("/admin/graph/ego?type=person&ref=1", headers=admin).json()
    assert person["center"]["detail"]["movie_count"] >= 1
    assert client.get("/admin/graph/schema", headers=admin).json()["nodes"]


def test_data_browser(client, admin):
    r = client.get("/admin/data/movies?q=Film 1&page_size=5", headers=admin).json()
    assert r["total"] >= 1 and len(r["rows"]) <= 5
    assert client.get("/admin/data/nope", headers=admin).status_code == 404
    users = client.get("/admin/data/users", headers=admin).json()
    assert "hashed_password" not in users["columns"]


def test_snapshot_create_list_delete(client, admin):
    snap = client.post("/admin/db/snapshots", json={"label": "test"}, headers=admin).json()
    names = [s["name"] for s in client.get("/admin/db/snapshots", headers=admin).json()]
    assert snap["name"] in names
    assert client.delete("/admin/db/snapshots/..%2Fx.db", headers=admin).status_code == 404
    assert client.delete(f"/admin/db/snapshots/{snap['name']}", headers=admin).json()["ok"]


# ── Embedding explorer ───────────────────────────────────────────────
def test_embeddings_need_admin(client, user):
    assert client.get("/admin/embeddings/options", headers=user).status_code == 403


def test_embedding_projection_and_neighbours(client, admin):
    opts = client.get("/admin/embeddings/options", headers=admin).json()
    spaces = {s["id"] for s in opts["spaces"]}
    assert {"content", "collab"} <= spaces            # test artifacts have no feature blocks
    vid = opts["active"]
    for method in ["pca", "tsne"]:
        r = client.get("/admin/embeddings/projection", params={"version": vid, "space": "content", "method": method}, headers=admin)
        assert r.status_code == 200, r.text
        body = r.json()
        assert len(body["points"]) == 40
        assert all(-1.0001 <= p["x"] <= 1.0001 and -1.0001 <= p["y"] <= 1.0001 for p in body["points"])
        assert body["points"][0]["title"].startswith("Film ")
    # second call is served from the cache file
    from src.ml import registry
    assert (registry.version_dir(vid) / "projections" / "content-tsne.json").exists()

    n = client.get("/admin/embeddings/neighbours", params={"version": vid, "space": "content", "movie_id": 5, "k": 5}, headers=admin).json()
    assert len(n["neighbours"]) == 5 and all(x["id"] != 5 for x in n["neighbours"])
    scores = [x["score"] for x in n["neighbours"]]
    assert scores == sorted(scores, reverse=True)

    collab = client.get("/admin/embeddings/projection", params={"space": "collab", "method": "pca"}, headers=admin).json()
    assert 0 < len(collab["points"]) <= 40


def test_embedding_bad_input(client, admin):
    assert client.get("/admin/embeddings/projection", params={"space": "nope"}, headers=admin).status_code == 400
    assert client.get("/admin/embeddings/projection", params={"method": "umap"}, headers=admin).status_code == 400
    assert client.get("/admin/embeddings/projection", params={"version": "../etc"}, headers=admin).status_code == 400


# ── MovieLens user ids never collide with app accounts ──────────────
def test_movielens_offset_migration_runs_once():
    from sqlalchemy import create_engine, text
    from config.settings import MOVIELENS_USER_OFFSET as OFF
    from src.models.base import _run_migrations
    eng = create_engine("sqlite://")
    with eng.begin() as c:
        c.execute(text("CREATE TABLE ratings (id INTEGER PRIMARY KEY, movie_id INT, user_id INT, rating FLOAT)"))
        c.execute(text("INSERT INTO ratings (movie_id, user_id, rating) VALUES (1, 1, 4.0), (2, 3, 5.0), (3, :big, 3.0)"),
                  {"big": OFF + 7})
        _run_migrations(c, {"ratings"})
        assert sorted(r[0] for r in c.execute(text("SELECT user_id FROM ratings"))) == [OFF + 1, OFF + 3, OFF + 7]
        # a later row below the offset (should never happen) is left alone on the next start
        c.execute(text("INSERT INTO ratings (movie_id, user_id, rating) VALUES (4, 2, 4.0)"))
        _run_migrations(c, {"ratings"})
        assert 2 in {r[0] for r in c.execute(text("SELECT user_id FROM ratings"))}


def test_ratings_ingestor_offsets_user_ids(client, tmp_path, monkeypatch):
    from config.settings import MOVIELENS_USER_OFFSET as OFF
    from src.models import SessionLocal, Rating, Movie
    from src.pipeline import ratings_ingestor as ri
    s = SessionLocal()
    s.add(Movie(id=9001, title="Unrated film", original_language="en"))
    s.commit()
    (tmp_path / "links.csv").write_text("movieId,imdbId,tmdbId\n77,1,9001\n")
    (tmp_path / "ratings.csv").write_text("userId,movieId,rating,timestamp\n" +
                                          "".join(f"{u},77,4.0,0\n" for u in range(1, 61)))
    monkeypatch.setattr(ri, "LINKS_FILE", str(tmp_path / "links.csv"))
    monkeypatch.setattr(ri, "RATINGS_FILE", str(tmp_path / "ratings.csv"))
    ri.ingest()
    ids = sorted(r[0] for r in s.query(Rating.user_id).filter(Rating.movie_id == 9001))
    s.close()
    assert ids == [OFF + u for u in range(1, 61)]
