"""Small, cached, synchronous TMDB lookups for the Taste Builder.

- popular_ids(): TMDB's live popularity ranking (this week) or the last 30 days' releases (this month),
  limited to the catalogue's own languages, cached for a few hours.
- person_photos(): a profile photo path per person, found by name on TMDB (the catalogue's people
  ids are local, not TMDB's). Callers store the result in people.profile_path so each name is
  looked up once.

Every call fails soft: on any error the caller gets an empty result and falls back to local data.
"""
import os
import time
import datetime
import threading
from concurrent.futures import ThreadPoolExecutor
from typing import Dict, Iterable, List, Optional, Tuple

import httpx
from dotenv import load_dotenv

load_dotenv()

BASE_URL = "https://api.themoviedb.org/3"
CACHE_SECONDS = 3 * 60 * 60
_cache: Dict[Tuple, Tuple[float, List[int]]] = {}
_lock = threading.Lock()


def _headers() -> Optional[dict]:
    token = os.getenv("TMDB_BEARER_TOKEN")
    if not token:
        return None
    # TMDB refuses requests without a browser-like User-Agent (the pipeline client sends the same).
    return {"Authorization": f"Bearer {token}", "User-Agent": "Mozilla/5.0"}


def _get(client: httpx.Client, endpoint: str, params: dict) -> Optional[dict]:
    """The JSON body, or None when TMDB could not be reached (so a miss is never stored as 'no photo')."""
    headers = _headers()
    if headers is None:
        return None
    for _ in range(2):
        try:
            r = client.get(f"{BASE_URL}/{endpoint}", headers=headers, params=params)
            if r.status_code == 200:
                return r.json()
        except httpx.HTTPError:
            pass
    return None


def popular_ids(window: str, languages: Iterable[str], pages: int = 3) -> List[int]:
    """TMDB ids, most popular first. window: 'week' (popular now) or 'month' (released in the last 30 days)."""
    langs = "|".join(sorted({l for l in languages if l}))
    key = (window, langs, pages)
    now = time.time()
    with _lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < CACHE_SECONDS:
            return hit[1]

    params = {"sort_by": "popularity.desc", "include_adult": "false"}
    if langs:
        params["with_original_language"] = langs
    if window == "month":
        today = datetime.date.today()
        params["primary_release_date.gte"] = (today - datetime.timedelta(days=30)).isoformat()
        params["primary_release_date.lte"] = today.isoformat()

    ids: List[int] = []
    try:
        with httpx.Client(timeout=8) as client:
            for page in range(1, pages + 1):
                data = _get(client, "discover/movie", {**params, "page": page}) or {}
                results = data.get("results", [])
                ids.extend(m["id"] for m in results if "id" in m)
                if page >= data.get("total_pages", 0):
                    break
    except httpx.HTTPError:
        ids = []

    if ids:
        with _lock:
            _cache[key] = (now, ids)
    return ids


def _find_photo(client: httpx.Client, name: str, department: str) -> Optional[str]:
    data = _get(client, "search/person", {"query": name, "include_adult": "false"})
    if data is None:
        return None
    results = data.get("results", [])
    exact = [p for p in results if p.get("name", "").lower() == name.lower()] or results
    preferred = [p for p in exact if p.get("known_for_department") == department] or exact
    for p in preferred:
        if p.get("profile_path"):
            return p["profile_path"]
    return ""  # looked up, no photo: stored as "" so it is not asked again


def person_photos(names: List[str], role: str) -> Dict[str, str]:
    """name -> profile_path ('' when TMDB has none). Names TMDB could not be reached for are left out."""
    if not names or _headers() is None:
        return {}
    department = "Directing" if role == "director" else "Acting"
    out: Dict[str, str] = {}
    try:
        with httpx.Client(timeout=6) as client, ThreadPoolExecutor(max_workers=8) as pool:
            for name, path in zip(names, pool.map(lambda n: _safe_find(client, n, department), names)):
                if path is not None:
                    out[name] = path
    except httpx.HTTPError:
        pass
    return out


def _safe_find(client: httpx.Client, name: str, department: str) -> Optional[str]:
    try:
        return _find_photo(client, name, department)
    except Exception:
        return None
