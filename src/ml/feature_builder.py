import numpy as np
import pandas as pd
import joblib
from pathlib import Path
from sklearn.preprocessing import MultiLabelBinarizer, normalize
from sklearn.feature_extraction.text import TfidfVectorizer
from scipy.sparse import hstack, csr_matrix

from src.utils.logger import log


# ── Constants ────────────────────────────────────────────────────────
TOP_LANGUAGES       = ["en", "hi", "te", "mr", "ta", "ja", "ko", "bn", "fr", "zh", "es", "it", "ml", "tl", "cn"]
TOP_DIRECTORS_COUNT = 200
TOP_CAST_COUNT      = 500
MAX_KEYWORD_FEATURES = 500
SENTENCE_MODEL      = "all-MiniLM-L6-v2"
ARTIFACTS_DIR       = Path("data/ml_artifacts")

# ── Feature weights ──────────────────────────────────────────────────
WEIGHTS = {
    "genre":      3.0,
    "language":   2.0,
    "numerical":  1.0,
    "keywords":   1.5,
    "director":   4.0,
    "cast":       3.0,
    "text":       2.0,
}


def build_features(df: pd.DataFrame):
    log("\n🔧 Building feature matrix...")
    df = df.copy()

    # ── 1. Fill nulls ────────────────────────────────────────────────
    median_year        = df["release_year"].median()
    df["release_year"] = df["release_year"].fillna(median_year)
    df["director"]     = df["director"].fillna("Unknown Director")
    df["runtime"]      = df["runtime"].clip(upper=300)
    df["cast"]         = df["cast"].apply(lambda x: x if isinstance(x, list) else [])
    df["text"]         = df["text"].fillna("")

    # ── 2. Genres ────────────────────────────────────────────────────
    log("   Encoding genres...")
    mlb_genres   = MultiLabelBinarizer()
    genre_matrix = mlb_genres.fit_transform(df["genres"])
    genre_names  = [f"genre_{g.lower().replace(' ', '_')}" for g in mlb_genres.classes_]
    log(f"   Genre features     : {len(genre_names)}")

    # ── 3. Language ──────────────────────────────────────────────────
    log("   Encoding languages...")
    def encode_language(lang):
        return lang if lang in TOP_LANGUAGES else "other"

    df["language_bucket"] = df["original_language"].apply(encode_language)
    lang_dummies = pd.get_dummies(df["language_bucket"], prefix="lang")
    for lang in TOP_LANGUAGES + ["other"]:
        col = f"lang_{lang}"
        if col not in lang_dummies.columns:
            lang_dummies[col] = 0
    lang_matrix = csr_matrix(lang_dummies.values.astype(np.float32))
    lang_names  = list(lang_dummies.columns)
    log(f"   Language features  : {len(lang_names)}")

    # ── 4. Numerical ─────────────────────────────────────────────────
    log("   Normalizing numerical fields...")
    year_min, year_max = df["release_year"].min(), df["release_year"].max()
    norm_year    = ((df["release_year"] - year_min) / (year_max - year_min)).values
    norm_rating  = (df["vote_average"] / 10.0).values
    norm_runtime = (df["runtime"] / 300.0).values
    numerical_matrix = csr_matrix(
        np.column_stack([norm_year, norm_rating, norm_runtime]).astype(np.float32)
    )
    numerical_names = ["num_year", "num_rating", "num_runtime"]
    log(f"   Numerical features : {len(numerical_names)}")

    # ── 5. Keywords TF-IDF ───────────────────────────────────────────
    log("   Encoding keywords (TF-IDF)...")
    keyword_docs   = df["keywords"].apply(lambda kws: " ".join(kws) if kws else "")
    tfidf_kw       = TfidfVectorizer(max_features=MAX_KEYWORD_FEATURES)
    keyword_matrix = tfidf_kw.fit_transform(keyword_docs)
    keyword_names  = [f"kw_{t}" for t in tfidf_kw.get_feature_names_out()]
    log(f"   Keyword features   : {len(keyword_names)}")

    # ── 6. Director ──────────────────────────────────────────────────
    log("   Encoding directors...")
    top_directors = (
        df["director"].value_counts()
        .head(TOP_DIRECTORS_COUNT).index.tolist()
    )
    df["director_bucket"] = df["director"].apply(
        lambda x: x if x in top_directors else "other_director"
    )
    dir_dummies     = pd.get_dummies(df["director_bucket"], prefix="dir")
    director_matrix = csr_matrix(dir_dummies.values.astype(np.float32))
    director_names  = list(dir_dummies.columns)
    log(f"   Director features  : {len(director_names)}")

    # ── 7. Cast ──────────────────────────────────────────────────────
    log("   Encoding cast...")
    all_cast = [name for cast_list in df["cast"] for name in cast_list]
    top_cast_series = pd.Series(all_cast).value_counts().head(TOP_CAST_COUNT)
    top_cast_set    = set(top_cast_series.index.tolist())

    def filter_cast(cast_list):
        return [name for name in cast_list if name in top_cast_set]

    mlb_cast    = MultiLabelBinarizer(classes=sorted(top_cast_set))
    cast_matrix = mlb_cast.fit_transform(df["cast"].apply(filter_cast))
    cast_names  = [f"cast_{n.lower().replace(' ', '_')}" for n in mlb_cast.classes_]
    log(f"   Cast features      : {len(cast_names)}")

    # ── 8. Text embeddings (overview + tagline) ──────────────────────
    log(f"   Encoding text with sentence-transformers ({SENTENCE_MODEL})...")
    log(f"   This may take a few minutes on first run...")
    from sentence_transformers import SentenceTransformer
    model       = SentenceTransformer(SENTENCE_MODEL)
    texts       = df["text"].tolist()
    embeddings  = model.encode(
        texts,
        batch_size    = 64,
        show_progress_bar = True,
        convert_to_numpy  = True,
    )
    text_matrix = csr_matrix(embeddings.astype(np.float32))
    text_names  = [f"text_{i}" for i in range(embeddings.shape[1])]
    log(f"   Text features      : {len(text_names)}")

    # ── 9. Apply weights and stack ───────────────────────────────────
    log("   Applying feature weights and stacking...")

    def w(matrix, weight):
        return csr_matrix(matrix * weight)

    feature_matrix = hstack([
        w(csr_matrix(genre_matrix.astype(np.float32)), WEIGHTS["genre"]),
        w(lang_matrix,                                  WEIGHTS["language"]),
        w(numerical_matrix,                             WEIGHTS["numerical"]),
        w(keyword_matrix,                               WEIGHTS["keywords"]),
        w(director_matrix,                              WEIGHTS["director"]),
        w(csr_matrix(cast_matrix.astype(np.float32)),  WEIGHTS["cast"]),
        w(text_matrix,                                  WEIGHTS["text"]),
    ])

    feature_names = (
        genre_names + lang_names + numerical_names +
        keyword_names + director_names + cast_names + text_names
    )
    movie_ids = df["movie_id"].values

    log(f"\n✅ Feature matrix ready")
    log(f"   Shape              : {feature_matrix.shape}")
    log(f"   Total features     : {feature_matrix.shape[1]}")
    log(f"   Movies             : {feature_matrix.shape[0]}")

    return feature_matrix, movie_ids, feature_names


def save_features(feature_matrix, movie_ids, feature_names):
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(feature_matrix, ARTIFACTS_DIR / "feature_matrix.pkl")
    joblib.dump(movie_ids,      ARTIFACTS_DIR / "movie_ids.pkl")
    joblib.dump(feature_names,  ARTIFACTS_DIR / "feature_names.pkl")
    log(f"💾 Saved feature artifacts to {ARTIFACTS_DIR}")


def load_features():
    feature_matrix = joblib.load(ARTIFACTS_DIR / "feature_matrix.pkl")
    movie_ids      = joblib.load(ARTIFACTS_DIR / "movie_ids.pkl")
    feature_names  = joblib.load(ARTIFACTS_DIR / "feature_names.pkl")
    log(f"📂 Loaded feature matrix: {feature_matrix.shape}")
    return feature_matrix, movie_ids, feature_names