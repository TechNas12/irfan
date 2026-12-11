"""
Train a new model version from the current database.

    uv run python run_train.py                 # train, activate, mirror into data/ml_artifacts
    uv run python run_train.py --no-activate   # train a candidate only (promote it from /admin)

Versions live in the model registry (ARTIFACTS_ROOT). By default the new
version is also copied into data/ml_artifacts, the folder built into the API
image, so the next image build ships it as the baseline.
"""
import argparse
import shutil
import time

from config.settings import BASELINE_ARTIFACTS_DIR
from src.admin.models import train_version
from src.ml import registry
from src.models import ensure_columns
from src.utils.logger import log


def run_train(label: str = "cli", activate: bool = True, mirror: bool = True) -> str:
    start = time.time()
    log("=" * 45)
    log("🧠 Movie Recommender — Model Training")
    log("=" * 45)
    ensure_columns()
    registry.ensure_baseline()
    vid = train_version({"label": label})
    if activate:
        registry.set_active(vid)
        log(f"   Active version → {vid} (restart the API, or promote from /admin, to serve it)")
    if mirror:
        BASELINE_ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
        for f in registry.ARTIFACT_FILES:
            src = registry.version_dir(vid) / f
            if src.exists():
                shutil.copy2(src, BASELINE_ARTIFACTS_DIR / f)
        log(f"   Mirrored into {BASELINE_ARTIFACTS_DIR}")
    log(f"✅ Training complete in {round(time.time() - start, 2)}s — version {vid}")
    return vid


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--label", default="cli")
    ap.add_argument("--no-activate", action="store_true")
    ap.add_argument("--no-mirror", action="store_true")
    a = ap.parse_args()
    run_train(a.label, activate=not a.no_activate, mirror=not a.no_mirror)
