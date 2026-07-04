import time
from run_pipeline import run as run_pipeline
from run_train import run_train
from src.utils.logger import log


if __name__ == "__main__":
    start = time.time()

    log("=" * 45)
    log("🚀 Movie Recommender — Full Pipeline")
    log("   Phase 1: Data ingestion")
    log("   Phase 2: Model training")
    log("=" * 45)

    # Phase 1 — fetch, enrich, save, sync ratings
    run_pipeline()

    # Phase 2 — retrain all models
    run_train()

    elapsed = round(time.time() - start, 2)
    log(f"\n🎉 Full pipeline complete in {elapsed}s")