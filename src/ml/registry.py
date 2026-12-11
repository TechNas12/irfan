"""
Model registry: versioned artifact folders plus a pointer to the live one.

    ARTIFACTS_ROOT/
        versions/<version_id>/*.pkl + meta.json
        active.json                {"version": "<version_id>", "activated_at": ...}

The model built into the image (data/ml_artifacts) is imported as
"v0-baseline" the first time the registry is empty, so a fresh deployment
keeps serving it. On Azure set ARTIFACTS_ROOT to persistent storage
(/home/data/ml_artifacts) so trained versions survive restarts and redeploys.
"""
import json
import re
import shutil
import threading
import zipfile
from datetime import datetime
from pathlib import Path

from config import settings
from src.utils.logger import log

# Files a version must have to be served (the rest are optional extras)
REQUIRED_FILES = ["content_matrix.pkl", "content_movie_ids.pkl", "als_model.pkl", "collab_movie_ids.pkl"]
ARTIFACT_FILES = REQUIRED_FILES + [
    "collab_user_ids.pkl", "collab_movie_to_idx.pkl", "collab_user_to_idx.pkl",
    "feature_matrix.pkl", "movie_ids.pkl", "feature_names.pkl",
]
_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$")
_lock = threading.RLock()


def default_params() -> dict:
    from src.ml import collab_model, feature_builder, recommender
    return {
        "weights": dict(feature_builder.WEIGHTS),
        "als": {
            "factors": collab_model.ALS_FACTORS,
            "iterations": collab_model.ALS_ITERATIONS,
            "regularization": collab_model.ALS_REGULARIZE,
        },
        "min_rating": collab_model.MIN_RATING,
        "collab_weight": recommender.COLLAB_WEIGHT,
        "sentence_model": feature_builder.SENTENCE_MODEL,
    }


def root() -> Path:
    return Path(settings.ARTIFACTS_ROOT)


def versions_dir() -> Path:
    return root() / "versions"


def _valid_id(version_id: str) -> str:
    if not version_id or not _ID_RE.match(version_id) or ".." in version_id:
        raise ValueError(f"Invalid version id: {version_id!r}")
    return version_id


def version_dir(version_id: str) -> Path:
    return versions_dir() / _valid_id(version_id)


def read_meta(version_id: str) -> dict:
    path = version_dir(version_id) / "meta.json"
    if not path.exists():
        return {"id": version_id}
    return json.loads(path.read_text(encoding="utf-8"))


def write_meta(version_id: str, meta: dict):
    path = version_dir(version_id) / "meta.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(meta, indent=2, default=str), encoding="utf-8")


def update_meta(version_id: str, **fields) -> dict:
    with _lock:
        meta = read_meta(version_id)
        meta.update(fields)
        write_meta(version_id, meta)
        return meta


def is_complete(version_id: str) -> bool:
    d = version_dir(version_id)
    return all((d / f).exists() for f in REQUIRED_FILES)


def _dir_size(d: Path) -> int:
    return sum(f.stat().st_size for f in d.rglob("*") if f.is_file())


def get_active_id() -> str | None:
    path = root() / "active.json"
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8")).get("version")
    except (ValueError, OSError):
        return None


def set_active(version_id: str):
    with _lock:
        if not is_complete(version_id):
            raise ValueError(f"Version {version_id} is missing artifact files")
        root().mkdir(parents=True, exist_ok=True)
        previous = get_active_id()
        tmp = root() / "active.json.tmp"
        tmp.write_text(json.dumps({
            "version": version_id,
            "previous": previous,
            "activated_at": datetime.now().isoformat(timespec="seconds"),
        }, indent=2), encoding="utf-8")
        tmp.replace(root() / "active.json")
        update_meta(version_id, last_activated_at=datetime.now().isoformat(timespec="seconds"))


def list_versions() -> list[dict]:
    if not versions_dir().exists():
        return []
    active = get_active_id()
    out = []
    for d in versions_dir().iterdir():
        if not d.is_dir():
            continue
        meta = read_meta(d.name)
        meta["id"] = d.name
        meta["active"] = d.name == active
        meta["complete"] = is_complete(d.name)
        meta["size_bytes"] = _dir_size(d)
        out.append(meta)
    out.sort(key=lambda m: m.get("created_at") or "", reverse=True)
    return out


def new_version_id(label: str = None) -> str:
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    slug = re.sub(r"[^a-z0-9]+", "-", (label or "").lower()).strip("-")[:30]
    return f"v{stamp}" + (f"-{slug}" if slug else "")


def ensure_baseline() -> str | None:
    """Import the image's data/ml_artifacts as v0-baseline when the registry is empty."""
    with _lock:
        if versions_dir().exists() and any(d.is_dir() for d in versions_dir().iterdir()):
            if get_active_id() is None:
                complete = [v["id"] for v in list_versions() if v["complete"]]
                if complete:
                    set_active(complete[0])
            return get_active_id()
        base = Path(settings.BASELINE_ARTIFACTS_DIR)
        if not all((base / f).exists() for f in REQUIRED_FILES):
            return None
        vid = "v0-baseline"
        dest = version_dir(vid)
        dest.mkdir(parents=True, exist_ok=True)
        for f in ARTIFACT_FILES:
            if (base / f).exists():
                shutil.copy2(base / f, dest / f)
        write_meta(vid, {
            "id": vid,
            "label": "Baseline (built into the image)",
            "source": "baseline",
            "created_at": datetime.fromtimestamp((base / "content_matrix.pkl").stat().st_mtime).isoformat(timespec="seconds"),
            "params": default_params(),
        })
        set_active(vid)
        log(f"📦 Registry initialised with {vid} from {base}")
        return vid


def active_dir() -> Path:
    """Folder the live recommender loads from."""
    vid = get_active_id()
    if vid and is_complete(vid):
        return version_dir(vid)
    return Path(settings.BASELINE_ARTIFACTS_DIR)


def active_params() -> dict:
    vid = get_active_id()
    meta = read_meta(vid) if vid else {}
    return {**default_params(), **(meta.get("params") or {})}


def delete_version(version_id: str):
    with _lock:
        if version_id == get_active_id():
            raise ValueError("Cannot delete the active version; promote another one first")
        d = version_dir(version_id)
        if not d.exists():
            raise FileNotFoundError(version_id)
        shutil.rmtree(d)


def export_zip(version_id: str, dest: Path) -> Path:
    d = version_dir(version_id)
    if not d.exists():
        raise FileNotFoundError(version_id)
    with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as z:
        for f in d.iterdir():
            if f.is_file():
                z.write(f, arcname=f.name)
    return dest


def import_zip(src: Path, label: str = None) -> str:
    """Import a version zip (flat .pkl files + optional meta.json). Rejects anything else."""
    allowed = set(ARTIFACT_FILES) | {"meta.json", "eval.json"}
    with zipfile.ZipFile(src) as z:
        names = {Path(n).name: n for n in z.namelist() if not n.endswith("/")}
        missing = [f for f in REQUIRED_FILES if f not in names]
        if missing:
            raise ValueError(f"Zip is missing {', '.join(missing)}")
        vid = new_version_id(label or "import")
        dest = version_dir(vid)
        dest.mkdir(parents=True, exist_ok=False)
        try:
            for name, member in names.items():
                if name not in allowed:
                    continue
                with z.open(member) as fin, open(dest / name, "wb") as fout:
                    shutil.copyfileobj(fin, fout)
        except Exception:
            shutil.rmtree(dest, ignore_errors=True)
            raise
    old = {}
    if (dest / "meta.json").exists():
        try:
            old = json.loads((dest / "meta.json").read_text(encoding="utf-8"))
        except ValueError:
            old = {}
    write_meta(vid, {
        **old,
        "id": vid,
        "label": label or old.get("label") or "Imported",
        "source": "import",
        "imported_from": old.get("id"),
        "created_at": datetime.now().isoformat(timespec="seconds"),
        "params": {**default_params(), **(old.get("params") or {})},
    })
    return vid


def load_recommender(version_id: str = None, catalog=None):
    """Build a HybridRecommender for a version (default: active)."""
    from src.ml.recommender import HybridRecommender
    vid = version_id or get_active_id()
    if vid and is_complete(vid):
        params = {**default_params(), **(read_meta(vid).get("params") or {})}
        return HybridRecommender(artifacts_dir=version_dir(vid), collab_weight=params["collab_weight"], catalog=catalog)
    return HybridRecommender(artifacts_dir=Path(settings.BASELINE_ARTIFACTS_DIR), catalog=catalog)


def training_available() -> tuple[bool, str]:
    """Training needs sentence-transformers (the `train` dependency group)."""
    import importlib.util
    if importlib.util.find_spec("sentence_transformers") is None:
        return False, ("sentence-transformers is not installed in this environment. "
                       "Install the `train` dependency group (uv sync --group train) to train here, "
                       "or train elsewhere and use Import.")
    return True, ""
