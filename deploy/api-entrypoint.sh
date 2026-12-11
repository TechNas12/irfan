#!/bin/sh
set -e

# On Azure App Service, DATABASE_PATH points at persistent storage
# (e.g. /home/data/movies.db). Seed it once from the image; never overwrite.
if [ ! -f "$DATABASE_PATH" ]; then
  echo "No database at $DATABASE_PATH - copying seed database from image"
  mkdir -p "$(dirname "$DATABASE_PATH")"
  cp /app/seed/movies.db "$DATABASE_PATH"
fi

exec uvicorn src.api.main:app --host 0.0.0.0 --port "${PORT:-8000}" --workers 1
