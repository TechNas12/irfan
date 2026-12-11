# ── Movie Recommender API (FastAPI) ─────────────────────────────
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PATH="/app/.venv/bin:$PATH"

# libgomp1: OpenMP runtime that the `implicit` ALS extension links against.
# python:3.12-slim does not ship it, so the API fails to import without it.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

WORKDIR /app

# Dependencies first (cached layer). --no-default-groups skips the "train"
# group, so PyTorch / sentence-transformers are not installed.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-default-groups --no-install-project

# Application code + trained model artifacts (read-only at runtime)
COPY config/ config/
COPY src/ src/
COPY data/ml_artifacts/ data/ml_artifacts/

# Seed database: copied to $DATABASE_PATH on first start (see entrypoint)
COPY data/movies.db /app/seed/movies.db

COPY deploy/api-entrypoint.sh /usr/local/bin/api-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/api-entrypoint.sh && chmod +x /usr/local/bin/api-entrypoint.sh

ENV DATABASE_PATH=/app/data/movies.db \
    PORT=8000
EXPOSE 8000

ENTRYPOINT ["/usr/local/bin/api-entrypoint.sh"]
