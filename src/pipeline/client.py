import os
import asyncio
import httpx
from dotenv import load_dotenv
from src.utils.logger import log, log_warn, log_error

load_dotenv()


class TMDBClient:
    BASE_URL = "https://api.themoviedb.org/3"

    def __init__(self):
        self.token = os.getenv("TMDB_BEARER_TOKEN")
        if not self.token:
            raise ValueError("TMDB_BEARER_TOKEN not found in .env")
        self.headers = {
            "Authorization": f"Bearer {self.token}",
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        }

    async def get(self, client: httpx.AsyncClient, endpoint: str, params: dict = {}) -> dict:
        url = f"{self.BASE_URL}/{endpoint}"

        for attempt in range(3):
            try:
                response = await client.get(url, headers=self.headers, params=params)

                if response.status_code == 200:
                    return response.json()
                elif response.status_code == 429:
                    log_warn(f"Rate limited on {endpoint}, waiting 10s")
                    await asyncio.sleep(10)
                elif response.status_code == 401:
                    raise PermissionError("Invalid API token")
                elif response.status_code == 404:
                    raise FileNotFoundError(f"Endpoint not found: {endpoint}")
                else:
                    raise ConnectionError(f"Unexpected status: {response.status_code}")

            except (httpx.ConnectError, httpx.ReadError, httpx.RemoteProtocolError):
                wait = 2 * (attempt + 1)
                log_warn(f"Connection reset on {endpoint} (attempt {attempt + 1}/3), retrying in {wait}s")
                await asyncio.sleep(wait)

        raise ConnectionError(f"Failed after 3 retries: {endpoint}")

    async def get_discover(self, client: httpx.AsyncClient, page: int = 1, params: dict = {}) -> dict:
        merged = {"sort_by": "popularity.desc", "page": page, **params}
        return await self.get(client, "discover/movie", merged)

    async def get_movie_detail(self, client: httpx.AsyncClient, movie_id: int) -> dict:
        return await self.get(client, f"movie/{movie_id}")

    async def get_movie_credits(self, client: httpx.AsyncClient, movie_id: int) -> dict:
        return await self.get(client, f"movie/{movie_id}/credits")

    async def get_movie_keywords(self, client: httpx.AsyncClient, movie_id: int) -> dict:
        return await self.get(client, f"movie/{movie_id}/keywords")

    async def search_person(self, client: httpx.AsyncClient, name: str) -> int | None:
        data = await self.get(client, "search/person", {"query": name})
        results = data.get("results", [])
        if results:
            log(f"  Person resolved: {name} → ID {results[0]['id']}")
            return results[0]["id"]
        log_warn(f"Person not found on TMDB: {name}")
        return None
    # ── Admin console lookups ────────────────────────────────────────
    async def search_people(self, client: httpx.AsyncClient, query: str) -> list:
        data = await self.get(client, "search/person", {"query": query, "include_adult": "false"})
        return data.get("results", [])

    async def search_companies(self, client: httpx.AsyncClient, query: str) -> list:
        data = await self.get(client, "search/company", {"query": query})
        return data.get("results", [])

    async def get_company(self, client: httpx.AsyncClient, company_id: int) -> dict:
        return await self.get(client, f"company/{company_id}")
