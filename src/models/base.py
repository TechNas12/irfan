from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from config.settings import DATABASE_URL


class Base(DeclarativeBase):
    pass


engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo=False
)

SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)


def get_session():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def init_db():
    Base.metadata.create_all(bind=engine)
    ensure_columns()

# (table, column, DDL) added after a database was first created. Additive and
# nullable (or defaulted) only, so older rows and the pipeline keep working.
_ADDED_COLUMNS = [
    ("people", "profile_path", "VARCHAR"),
    ("people", "tmdb_id", "INTEGER"),
    ("movies", "vote_count", "INTEGER"),
    ("movies", "ingested_at", "DATETIME"),
    ("movies", "details_version", "INTEGER"),
    ("users", "is_admin", "BOOLEAN NOT NULL DEFAULT 0"),
]

_ensured_for = set()


def ensure_columns():
    """Create tables and add columns introduced after a database was created
    (SQLite has no migrations here). Runs once per engine URL per process."""
    from sqlalchemy import inspect, text
    import src.models  # noqa: F401  (registers every model on Base.metadata)

    key = str(engine.url)
    if key in _ensured_for:
        return
    Base.metadata.create_all(bind=engine)   # only creates missing tables
    insp = inspect(engine)
    tables = set(insp.get_table_names())
    for table, column, ddl in _ADDED_COLUMNS:
        if table not in tables:
            continue
        cols = {c["name"] for c in insp.get_columns(table)}
        if column not in cols:
            with engine.begin() as conn:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
    with engine.begin() as conn:
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_people_tmdb_id ON people (tmdb_id)"))
        _run_migrations(conn, tables)
    _ensured_for.add(key)


def _run_migrations(conn, tables):
    """One-off data migrations, each recorded in schema_migrations so it runs once per database."""
    from sqlalchemy import text
    from config.settings import MOVIELENS_USER_OFFSET

    conn.execute(text("CREATE TABLE IF NOT EXISTS schema_migrations ("
                      "name VARCHAR PRIMARY KEY, applied_at DATETIME DEFAULT CURRENT_TIMESTAMP)"))
    done = {r[0] for r in conn.execute(text("SELECT name FROM schema_migrations"))}

    # MovieLens ratings used to keep the raw MovieLens userId, which collides with app
    # account ids (account 1 = MovieLens user 1). The app never writes to ratings, so
    # every existing row is a MovieLens row: move them all into the offset range.
    name = "movielens_user_offset"
    if name not in done:
        moved = 0
        if "ratings" in tables:
            moved = conn.execute(text("UPDATE ratings SET user_id = user_id + :off WHERE user_id < :off"),
                                 {"off": MOVIELENS_USER_OFFSET}).rowcount
        conn.execute(text("INSERT INTO schema_migrations (name) VALUES (:n)"), {"n": name})
        if moved:
            import logging
            logging.getLogger("pipeline").info(f"Moved {moved:,} MovieLens ratings to user ids >= {MOVIELENS_USER_OFFSET:,}")
