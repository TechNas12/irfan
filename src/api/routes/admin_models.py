"""Admin console: model training, versions, evaluation and production promotion."""
import json
import shutil
import tempfile
import zipfile
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from config.settings import EVAL_REPORTS_DIR
from src.admin import jobs
from src.admin.models import promote
from src.api.auth import require_admin
from src.ml import registry
from src.models import User

router = APIRouter(prefix="/admin/models", tags=["Admin"], dependencies=[Depends(require_admin)])


class ALSIn(BaseModel):
    factors: int = Field(50, ge=4, le=512)
    iterations: int = Field(20, ge=1, le=200)
    regularization: float = Field(0.1, ge=0, le=10)


class EvalIn(BaseModel):
    protocols: list[str] = Field(default_factory=lambda: ["personalised", "item_to_item", "collection", "filters"])
    max_users: int = Field(500, ge=50, le=20000)
    ks: list[int] = Field(default_factory=lambda: [10, 20])
    seed: int = 42


class TrainIn(BaseModel):
    label: str = ""
    weights: dict[str, float] = Field(default_factory=dict)
    als: ALSIn = Field(default_factory=ALSIn)
    min_rating: float = Field(4.0, ge=0.5, le=5)
    collab_weight: float = Field(0.4, ge=0, le=1)
    evaluate: bool = True
    eval: EvalIn = Field(default_factory=EvalIn)
    promote: bool = False


class EvaluateIn(EvalIn):
    version: Optional[str] = None


@router.get("")
def versions():
    ok, why = registry.training_available()
    return {"active": registry.get_active_id(), "versions": registry.list_versions(),
            "defaults": registry.default_params(), "training_available": ok, "training_reason": why}


@router.post("/train")
def train(body: TrainIn, me: User = Depends(require_admin)):
    ok, why = registry.training_available()
    if not ok:
        raise HTTPException(400, why)
    return {"job_id": jobs.submit("train", body.model_dump(), me.id, label=body.label or "Train")}


@router.post("/evaluate")
def evaluate(body: EvaluateIn, me: User = Depends(require_admin)):
    vid = body.version or registry.get_active_id()
    if not vid or not registry.is_complete(vid):
        raise HTTPException(404, "Version not found")
    params = {**body.model_dump(), "version": vid}
    return {"job_id": jobs.submit("evaluate", params, me.id, label=f"Evaluate {vid}")}


@router.get("/eval-reports")
def eval_reports():
    if not EVAL_REPORTS_DIR.exists():
        return []
    out = []
    for f in sorted(EVAL_REPORTS_DIR.glob("*.json"), reverse=True):
        if f.name == "latest.json":
            continue
        try:
            meta = json.loads(f.read_text(encoding="utf-8")).get("meta", {})
        except ValueError:
            continue
        out.append({"name": f.name, **meta})
    return out[:100]


@router.get("/eval-reports/{name}")
def eval_report(name: str):
    path = (EVAL_REPORTS_DIR / name).resolve()
    if path.parent != EVAL_REPORTS_DIR.resolve() or path.suffix != ".json" or not path.exists():
        raise HTTPException(404, "Report not found")
    return json.loads(path.read_text(encoding="utf-8"))


@router.get("/{version_id}")
def version(version_id: str):
    try:
        d = registry.version_dir(version_id)
    except ValueError as e:
        raise HTTPException(400, str(e))
    if not d.exists():
        raise HTTPException(404, "Version not found")
    meta = registry.read_meta(version_id)
    meta["active"] = version_id == registry.get_active_id()
    eval_path = d / "eval.json"
    meta["eval"] = json.loads(eval_path.read_text(encoding="utf-8")) if eval_path.exists() else None
    meta["files"] = sorted((f.name, f.stat().st_size) for f in d.iterdir() if f.is_file())
    return meta


@router.post("/{version_id}/promote")
def promote_version(version_id: str):
    try:
        registry.version_dir(version_id)
        return promote(version_id)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/rollback")
def rollback():
    """Promote the version that was active before the current one."""
    active_file = registry.root() / "active.json"
    prev = json.loads(active_file.read_text(encoding="utf-8")).get("previous") if active_file.exists() else None
    if not prev or not registry.is_complete(prev):
        raise HTTPException(400, "No previous version to roll back to")
    return promote(prev)


class LabelIn(BaseModel):
    label: str = Field(..., max_length=120)
    notes: str = ""


@router.patch("/{version_id}")
def relabel(version_id: str, body: LabelIn):
    if not registry.version_dir(version_id).exists():
        raise HTTPException(404, "Version not found")
    return registry.update_meta(version_id, label=body.label, notes=body.notes)


@router.delete("/{version_id}")
def delete(version_id: str):
    try:
        registry.delete_version(version_id)
    except FileNotFoundError:
        raise HTTPException(404, "Version not found")
    except ValueError as e:
        raise HTTPException(400, str(e))
    return {"ok": True}


@router.get("/{version_id}/export")
def export(version_id: str, background: BackgroundTasks):
    try:
        tmp = Path(tempfile.mkdtemp()) / f"{version_id}.zip"
        registry.export_zip(version_id, tmp)
    except (FileNotFoundError, ValueError):
        raise HTTPException(404, "Version not found")
    background.add_task(shutil.rmtree, tmp.parent, True)
    return FileResponse(tmp, filename=tmp.name, media_type="application/zip")


@router.post("/import")
def import_version(file: UploadFile = File(...), label: str = Form("")):
    if not (file.filename or "").endswith(".zip"):
        raise HTTPException(400, "Upload a .zip exported from another instance")
    tmpdir = Path(tempfile.mkdtemp())
    try:
        path = tmpdir / "upload.zip"
        with open(path, "wb") as f:
            shutil.copyfileobj(file.file, f)
        vid = registry.import_zip(path, label or None)
    except (ValueError, zipfile.BadZipFile) as e:
        raise HTTPException(400, str(e))
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)
    return {"version": vid}
