import time
from src.ml.feature_extractor import extract_features
from src.ml.feature_builder import build_features, save_features
from src.ml.collab_model import run_collab_pipeline
from src.ml.content_model import run_content_pipeline
from src.utils.logger import log


def run_train():
    start = time.time()

    log("=" * 45)
    log("🧠 Movie Recommender — Model Training")
    log("=" * 45)

    # Step 1 — extract raw features from DB
    log("\n📦 Step 1 — Feature Extraction")
    df = extract_features()

    # Step 2 — build and save feature matrix
    log("\n🔧 Step 2 — Feature Engineering")
    matrix, movie_ids, feature_names = build_features(df)
    save_features(matrix, movie_ids, feature_names)

    # Step 3 — train collaborative filtering model
    log("\n🤝 Step 3 — Collaborative Filtering (ALS)")
    run_collab_pipeline()

    # Step 4 — build content model from saved features
    log("\n🎯 Step 4 — Content-Based Model")
    run_content_pipeline()

    elapsed = round(time.time() - start, 2)
    log(f"\n{'='*45}")
    log(f"✅ Training complete in {elapsed}s")
    log(f"   Artifacts saved to: data/ml_artifacts/")
    log(f"{'='*45}")


if __name__ == "__main__":
    run_train()