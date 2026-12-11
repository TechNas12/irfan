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

def ensure_columns():
    """Add columns introduced after a database was created (SQLite has no migrations here).
    Additive and nullable only, so older rows and the pipeline keep working."""
    from sqlalchemy import inspect, text
    insp = inspect(engine)
    if "people" in insp.get_table_names():
        cols = {c["name"] for c in insp.get_columns("people")}
        if "profile_path" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE people ADD COLUMN profile_path VARCHAR"))
