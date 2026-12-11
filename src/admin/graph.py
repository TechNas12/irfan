"""
Graph views of the catalogue for the admin console.

  schema()   entity types (node size = rows) and the join tables between them
  network()  top-N entities of one kind with weighted co-occurrence edges
             (co-stars, co-productions, genre pairs ...) or a bipartite view
             (director ↔ actor, language ↔ genre, collection ↔ movie)
  ego()      one node's neighbourhood, for click-to-expand

Everything is plain SQL over SQLite, capped so the browser stays responsive.
"""
from sqlalchemy import text

from src.models import engine

MAX_NODES = 400
MAX_EDGES = 3000

# kind -> how to read it: link = (movie_id, entity) rows, table/name for labels
ENTITIES = {
    "actor":      {"link": "SELECT movie_id, person_id AS eid FROM movie_cast",
                   "label": "SELECT id, name FROM people WHERE id IN ({ids})", "type": "person"},
    "director":   {"link": "SELECT movie_id, person_id AS eid FROM movie_directors",
                   "label": "SELECT id, name FROM people WHERE id IN ({ids})", "type": "person"},
    "crew":       {"link": "SELECT DISTINCT movie_id, person_id AS eid FROM movie_crew{job_where}",
                   "label": "SELECT id, name FROM people WHERE id IN ({ids})", "type": "person"},
    "company":    {"link": "SELECT movie_id, company_id AS eid FROM movie_companies",
                   "label": "SELECT id, name FROM companies WHERE id IN ({ids})", "type": "company"},
    "genre":      {"link": "SELECT movie_id, genre_id AS eid FROM movie_genres",
                   "label": "SELECT id, name FROM genres WHERE id IN ({ids})", "type": "genre"},
    "keyword":    {"link": "SELECT movie_id, keyword_id AS eid FROM movie_keywords",
                   "label": "SELECT id, name FROM keywords WHERE id IN ({ids})", "type": "keyword"},
    "country":    {"link": "SELECT movie_id, country_id AS eid FROM movie_countries",
                   "label": "SELECT id, name FROM countries WHERE id IN ({ids})", "type": "country"},
    "language":   {"link": "SELECT id AS movie_id, original_language AS eid FROM movies WHERE original_language IS NOT NULL AND original_language != ''",
                   "label": None, "type": "language"},
    "spoken":     {"link": "SELECT movie_id, language_id AS eid FROM movie_spoken_languages",
                   "label": "SELECT id, COALESCE(name, code) FROM languages WHERE id IN ({ids})", "type": "spoken"},
    "collection": {"link": "SELECT id AS movie_id, collection_id AS eid FROM movies WHERE collection_id IS NOT NULL",
                   "label": "SELECT id, name FROM collections WHERE id IN ({ids})", "type": "collection"},
    "movie":      {"link": "SELECT id AS movie_id, id AS eid FROM movies",
                   "label": "SELECT id, title FROM movies WHERE id IN ({ids})", "type": "movie"},
}

# network views: one entity (co-occurrence) or two (bipartite)
VIEWS = {
    "actor":      {"title": "Actors · co-stars",                  "a": "actor"},
    "director":   {"title": "Directors ↔ their actors",           "a": "director", "b": "actor"},
    "crew":       {"title": "Crew · worked together",             "a": "crew"},
    "company":    {"title": "Studios · co-productions",           "a": "company"},
    "studio_director": {"title": "Studios ↔ directors",           "a": "company", "b": "director"},
    "genre":      {"title": "Genres · appear together",           "a": "genre"},
    "language":   {"title": "Languages ↔ genres",                 "a": "language", "b": "genre"},
    "country":    {"title": "Countries · co-productions",         "a": "country"},
    "keyword":    {"title": "Keywords · appear together",         "a": "keyword"},
    "collection": {"title": "Collections ↔ films",                "a": "collection", "b": "movie"},
}

LANGUAGE_NAMES = {
    "en": "English", "hi": "Hindi", "te": "Telugu", "ta": "Tamil", "ml": "Malayalam", "mr": "Marathi",
    "gu": "Gujarati", "kn": "Kannada", "bn": "Bengali", "pa": "Punjabi", "ja": "Japanese", "ko": "Korean",
    "zh": "Chinese", "cn": "Cantonese", "fr": "French", "es": "Spanish", "de": "German", "it": "Italian",
    "ru": "Russian", "pt": "Portuguese", "tl": "Tagalog", "ur": "Urdu", "or": "Odia", "as": "Assamese",
}


def _movie_filter(language=None, genre=None, year_from=None, year_to=None, company=None):
    """SQL for the filtered movie set (CTE fm) and its bind params."""
    where, params = ["1=1"], {}
    if language:
        where.append("m.original_language = :f_lang")
        params["f_lang"] = language
    if genre:
        where.append("m.id IN (SELECT mg.movie_id FROM movie_genres mg JOIN genres g ON g.id = mg.genre_id "
                     "WHERE lower(g.name) = lower(:f_genre))")
        params["f_genre"] = genre
    if year_from:
        where.append("CAST(substr(m.release_date, 1, 4) AS INTEGER) >= :f_yf")
        params["f_yf"] = int(year_from)
    if year_to:
        where.append("CAST(substr(m.release_date, 1, 4) AS INTEGER) <= :f_yt")
        params["f_yt"] = int(year_to)
    if company:
        where.append("m.id IN (SELECT movie_id FROM movie_companies WHERE company_id = :f_company)")
        params["f_company"] = int(company)
    return f"SELECT m.id FROM movies m WHERE {' AND '.join(where)}", params


def _link(kind, job=None):
    sql = ENTITIES[kind]["link"]
    if "{job_where}" in sql:
        sql = sql.replace("{job_where}", " WHERE job = :f_job" if job else "")
    return sql


def _labels(conn, kind, ids):
    if not ids:
        return {}
    if kind == "language":
        return {i: LANGUAGE_NAMES.get(i, i) for i in ids}
    if all(isinstance(i, int) for i in ids):
        id_list = ",".join(str(int(i)) for i in ids)
    else:
        return {i: str(i) for i in ids}
    return {r[0]: r[1] for r in conn.execute(text(ENTITIES[kind]["label"].format(ids=id_list)))}


def _node_id(kind, eid):
    return f"{ENTITIES[kind]['type']}:{eid}"


def _top(conn, kind, fm_sql, params, limit, job=None):
    sql = f"""
        WITH fm AS ({fm_sql}), l AS ({_link(kind, job)})
        SELECT l.eid, COUNT(DISTINCT l.movie_id) AS n
        FROM l JOIN fm ON fm.id = l.movie_id
        GROUP BY l.eid ORDER BY n DESC LIMIT :lim
    """
    return [(r[0], r[1]) for r in conn.execute(text(sql), {**params, "f_job": job, "lim": limit})]


def network(view="actor", limit=80, min_weight=1, language=None, genre=None, year_from=None,
            year_to=None, company=None, job=None):
    if view not in VIEWS:
        raise ValueError(f"Unknown view {view!r}; one of {', '.join(VIEWS)}")
    spec = VIEWS[view]
    limit = max(5, min(int(limit), MAX_NODES))
    min_weight = max(1, int(min_weight))
    fm_sql, params = _movie_filter(language, genre, year_from, year_to, company)

    with engine.connect() as conn:
        a = spec["a"]
        if "b" not in spec:
            top = _top(conn, a, fm_sql, params, limit, job)
            ids = [t[0] for t in top]
            edges = []
            if ids:
                sql = f"""
                    WITH fm AS ({fm_sql}), l AS ({_link(a, job)}),
                         t AS (SELECT l.movie_id, l.eid FROM l JOIN fm ON fm.id = l.movie_id
                               WHERE l.eid IN (SELECT value FROM json_each(:ids)))
                    SELECT x.eid, y.eid, COUNT(DISTINCT x.movie_id) AS w
                    FROM t x JOIN t y ON x.movie_id = y.movie_id AND x.eid < y.eid
                    GROUP BY x.eid, y.eid HAVING w >= :minw
                    ORDER BY w DESC LIMIT :maxe
                """
                import json
                rows = conn.execute(text(sql), {**params, "f_job": job, "ids": json.dumps(ids),
                                                "minw": min_weight, "maxe": MAX_EDGES})
                edges = [{"source": _node_id(a, r[0]), "target": _node_id(a, r[1]), "weight": r[2]} for r in rows]
            labels = _labels(conn, a, ids)
            nodes = [{"id": _node_id(a, eid), "ref": eid, "type": ENTITIES[a]["type"], "group": a,
                      "label": labels.get(eid, str(eid)), "size": n} for eid, n in top]
        else:
            b = spec["b"]
            top_a = _top(conn, a, fm_sql, params, max(5, limit // 3) if b in ("actor", "movie", "director") else limit, job)
            a_ids = [t[0] for t in top_a]
            edges, b_count = [], {}
            if a_ids:
                import json
                sql = f"""
                    WITH fm AS ({fm_sql}), la AS ({_link(a, job)}), lb AS ({_link(b, job)})
                    SELECT la.eid, lb.eid, COUNT(DISTINCT la.movie_id) AS w
                    FROM la JOIN fm ON fm.id = la.movie_id JOIN lb ON lb.movie_id = la.movie_id
                    WHERE la.eid IN (SELECT value FROM json_each(:ids))
                    GROUP BY la.eid, lb.eid HAVING w >= :minw
                    ORDER BY w DESC LIMIT :maxe
                """
                rows = list(conn.execute(text(sql), {**params, "f_job": job, "ids": json.dumps(a_ids),
                                                     "minw": min_weight, "maxe": min(MAX_EDGES, limit * 6)}))
                for ra, rb, w in rows:
                    edges.append({"source": _node_id(a, ra), "target": _node_id(b, rb), "weight": w})
                    b_count[rb] = b_count.get(rb, 0) + w
            # keep the strongest b-nodes within the node budget
            keep_b = sorted(b_count, key=b_count.get, reverse=True)[:max(5, limit)]
            keep_set = {_node_id(b, x) for x in keep_b}
            edges = [e for e in edges if e["target"] in keep_set]
            la, lb = _labels(conn, a, a_ids), _labels(conn, b, keep_b)
            nodes = [{"id": _node_id(a, eid), "ref": eid, "type": ENTITIES[a]["type"], "group": a,
                      "label": la.get(eid, str(eid)), "size": n} for eid, n in top_a]
            nodes += [{"id": _node_id(b, eid), "ref": eid, "type": ENTITIES[b]["type"], "group": b,
                       "label": lb.get(eid, str(eid)), "size": b_count[eid]} for eid in keep_b]

    return {"view": view, "title": spec["title"], "nodes": nodes, "edges": edges,
            "filters": {"language": language, "genre": genre, "year_from": year_from, "year_to": year_to,
                        "company": company, "job": job, "min_weight": min_weight, "limit": limit}}


def schema():
    tables = {
        "movies": "Movies", "people": "People", "genres": "Genres", "keywords": "Keywords",
        "countries": "Countries", "collections": "Collections", "companies": "Studios",
        "languages": "Spoken languages", "users": "Users", "ratings": "Ratings",
    }
    links = [
        ("movie_cast", "movies", "people", "cast"),
        ("movie_directors", "movies", "people", "directed"),
        ("movie_crew", "movies", "people", "crew"),
        ("movie_genres", "movies", "genres", "genre"),
        ("movie_keywords", "movies", "keywords", "keyword"),
        ("movie_countries", "movies", "countries", "produced in"),
        ("movie_companies", "movies", "companies", "produced by"),
        ("movie_spoken_languages", "movies", "languages", "spoken"),
        ("ratings", "ratings", "movies", "rates"),
        ("user_watched_movies", "users", "movies", "watched"),
        ("user_favourite_people", "users", "people", "favourite"),
    ]
    with engine.connect() as conn:
        existing = {r[0] for r in conn.execute(text("SELECT name FROM sqlite_master WHERE type='table'"))}

        def count(t):
            return conn.execute(text(f"SELECT COUNT(*) FROM {t}")).scalar() if t in existing else 0

        nodes = [{"id": f"table:{t}", "ref": t, "type": "table", "group": "table", "label": label, "size": count(t)}
                 for t, label in tables.items() if t in existing]
        edges = [{"source": f"table:{a}", "target": f"table:{b}", "weight": count(t), "label": f"{label} ({t})"}
                 for t, a, b, label in links if t in existing and a in existing and b in existing]
        coll = count("movies") and conn.execute(text("SELECT COUNT(*) FROM movies WHERE collection_id IS NOT NULL")).scalar()
        if "collections" in existing:
            edges.append({"source": "table:movies", "target": "table:collections", "weight": coll, "label": "in collection"})
        details = conn.execute(text("SELECT COUNT(*) FROM movies WHERE details_version IS NOT NULL")).scalar()
        crew_people = count("movie_crew") and conn.execute(text("SELECT COUNT(DISTINCT person_id) FROM movie_crew")).scalar()
        total_movies = count("movies")
    return {"nodes": nodes, "edges": edges,
            "coverage": {"movies_with_details": details, "movies": total_movies, "crew_people": crew_people}}


MOVIE_COLS = "m.id, m.title, substr(m.release_date,1,4), m.poster_path, m.original_language, m.vote_average, m.popularity"


def _movie_row(r):
    return {"id": r[0], "title": r[1], "year": r[2], "poster_path": r[3], "language": r[4],
            "vote_average": r[5], "popularity": r[6]}


# for ego(): which link tables connect a movie to each neighbour kind
_MOVIE_NEIGHBOURS = [
    ("director", "SELECT p.id, p.name FROM movie_directors l JOIN people p ON p.id = l.person_id WHERE l.movie_id = :id", None),
    ("actor", "SELECT p.id, p.name FROM movie_cast l JOIN people p ON p.id = l.person_id WHERE l.movie_id = :id ORDER BY l.cast_order", None),
    ("crew", "SELECT p.id, p.name || ' · ' || l.job FROM movie_crew l JOIN people p ON p.id = l.person_id WHERE l.movie_id = :id", None),
    ("company", "SELECT c.id, c.name FROM movie_companies l JOIN companies c ON c.id = l.company_id WHERE l.movie_id = :id", None),
    ("genre", "SELECT g.id, g.name FROM movie_genres l JOIN genres g ON g.id = l.genre_id WHERE l.movie_id = :id", None),
    ("keyword", "SELECT k.id, k.name FROM movie_keywords l JOIN keywords k ON k.id = l.keyword_id WHERE l.movie_id = :id LIMIT 12", None),
    ("country", "SELECT c.id, c.name FROM movie_countries l JOIN countries c ON c.id = l.country_id WHERE l.movie_id = :id", None),
    ("collection", "SELECT c.id, c.name FROM movies m JOIN collections c ON c.id = m.collection_id WHERE m.id = :id", None),
]

# entity type -> SQL returning its movies (most popular first)
_ENTITY_MOVIES = {
    "person": "SELECT DISTINCT {cols} FROM movies m WHERE m.id IN (SELECT movie_id FROM movie_cast WHERE person_id = :id "
              "UNION SELECT movie_id FROM movie_directors WHERE person_id = :id UNION SELECT movie_id FROM movie_crew WHERE person_id = :id)",
    "company": "SELECT {cols} FROM movies m JOIN movie_companies l ON l.movie_id = m.id WHERE l.company_id = :id",
    "genre": "SELECT {cols} FROM movies m JOIN movie_genres l ON l.movie_id = m.id WHERE l.genre_id = :id",
    "keyword": "SELECT {cols} FROM movies m JOIN movie_keywords l ON l.movie_id = m.id WHERE l.keyword_id = :id",
    "country": "SELECT {cols} FROM movies m JOIN movie_countries l ON l.movie_id = m.id WHERE l.country_id = :id",
    "collection": "SELECT {cols} FROM movies m WHERE m.collection_id = :id",
    "language": "SELECT {cols} FROM movies m WHERE m.original_language = :id",
    "spoken": "SELECT {cols} FROM movies m JOIN movie_spoken_languages l ON l.movie_id = m.id WHERE l.language_id = :id",
}
_ENTITY_NAME = {
    "person": "SELECT name, tmdb_id, profile_path FROM people WHERE id = :id",
    "company": "SELECT name, tmdb_id, logo_path FROM companies WHERE id = :id",
    "genre": "SELECT name, NULL, NULL FROM genres WHERE id = :id",
    "keyword": "SELECT name, NULL, NULL FROM keywords WHERE id = :id",
    "country": "SELECT name, NULL, NULL FROM countries WHERE id = :id",
    "collection": "SELECT name, NULL, NULL FROM collections WHERE id = :id",
    "spoken": "SELECT COALESCE(name, code), NULL, NULL FROM languages WHERE id = :id",
}


def ego(node_type: str, ref, limit: int = 25):
    """Neighbourhood of one node. Movies connect to everything; other nodes connect to their movies."""
    limit = max(5, min(int(limit), 120))
    with engine.connect() as conn:
        if node_type == "movie":
            r = conn.execute(text(f"SELECT {MOVIE_COLS} FROM movies m WHERE m.id = :id"), {"id": int(ref)}).first()
            if not r:
                raise LookupError("movie not found")
            center = {"id": f"movie:{r[0]}", "ref": r[0], "type": "movie", "group": "movie", "label": r[1],
                      "detail": _movie_row(r)}
            nodes, edges = [center], []
            for kind, sql, _ in _MOVIE_NEIGHBOURS:
                for eid, name in conn.execute(text(sql), {"id": int(ref)}):
                    nid = _node_id(kind, eid)
                    if not any(n["id"] == nid for n in nodes):
                        nodes.append({"id": nid, "ref": eid, "type": ENTITIES[kind]["type"], "group": kind,
                                      "label": name, "size": 1})
                    edges.append({"source": center["id"], "target": nid, "weight": 1, "label": kind})
            return {"center": center, "nodes": nodes, "edges": edges}

        if node_type not in _ENTITY_MOVIES:
            raise ValueError(f"Unknown node type {node_type!r}")
        key = ref if node_type == "language" else int(ref)
        if node_type == "language":
            name, tmdb_id, image = LANGUAGE_NAMES.get(ref, ref), None, None
        else:
            row = conn.execute(text(_ENTITY_NAME[node_type]), {"id": key}).first()
            if not row:
                raise LookupError(f"{node_type} not found")
            name, tmdb_id, image = row
        total = conn.execute(text(f"SELECT COUNT(*) FROM ({_ENTITY_MOVIES[node_type].format(cols='m.id')})"), {"id": key}).scalar()
        movies = [_movie_row(r) for r in conn.execute(
            text(_ENTITY_MOVIES[node_type].format(cols=MOVIE_COLS) + " ORDER BY m.popularity DESC LIMIT :lim"),
            {"id": key, "lim": limit})]
        roles = {}
        if node_type == "person":
            for label, sql in [("actor", "SELECT COUNT(*) FROM movie_cast WHERE person_id = :id"),
                               ("director", "SELECT COUNT(*) FROM movie_directors WHERE person_id = :id"),
                               ("crew", "SELECT COUNT(*) FROM movie_crew WHERE person_id = :id")]:
                roles[label] = conn.execute(text(sql), {"id": key}).scalar()
            roles["jobs"] = [r[0] for r in conn.execute(
                text("SELECT DISTINCT job FROM movie_crew WHERE person_id = :id"), {"id": key})]
        nid = f"{node_type}:{ref}"
        center = {"id": nid, "ref": ref, "type": node_type, "group": node_type, "label": name,
                  "detail": {"name": name, "tmdb_id": tmdb_id, "image": image, "movie_count": total,
                             "roles": roles or None, "movies": movies}}
        nodes = [center] + [{"id": f"movie:{m['id']}", "ref": m["id"], "type": "movie", "group": "movie",
                             "label": m["title"], "size": 1} for m in movies]
        edges = [{"source": nid, "target": f"movie:{m['id']}", "weight": 1} for m in movies]
        return {"center": center, "nodes": nodes, "edges": edges}


def search(q: str, limit: int = 8):
    like = f"%{q.strip()}%"
    out = []
    with engine.connect() as conn:
        for t, sql in [
            ("movie", "SELECT id, title FROM movies WHERE title LIKE :q ORDER BY popularity DESC LIMIT :lim"),
            ("person", "SELECT p.id, p.name FROM people p WHERE p.name LIKE :q LIMIT :lim"),
            ("company", "SELECT id, name FROM companies WHERE name LIKE :q LIMIT :lim"),
            ("genre", "SELECT id, name FROM genres WHERE name LIKE :q LIMIT :lim"),
            ("keyword", "SELECT id, name FROM keywords WHERE name LIKE :q LIMIT :lim"),
            ("collection", "SELECT id, name FROM collections WHERE name LIKE :q LIMIT :lim"),
            ("country", "SELECT id, name FROM countries WHERE name LIKE :q LIMIT :lim"),
        ]:
            out += [{"type": t, "ref": r[0], "label": r[1]} for r in conn.execute(text(sql), {"q": like, "lim": limit})]
    return out
