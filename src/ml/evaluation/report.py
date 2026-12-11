"""Writes evaluation results as JSON + Markdown and compares two runs."""
import json
import shutil
from datetime import datetime
from pathlib import Path

from config.settings import EVAL_REPORTS_DIR as REPORTS_DIR

# Metrics shown in the Markdown tables (all others stay in the JSON)
TABLE_METRICS = [
    "hr@10", "ndcg@10", "recall@10", "mrr", "coverage@10",
    "diversity@10", "novelty@10", "popularity_pct@10", "empty_rate", "latency_p50_ms",
]
# Metrics where lower is better (for the comparison arrows)
LOWER_IS_BETTER = {"empty_rate", "latency_p50_ms", "latency_p95_ms", "popularity_pct@10"}


def _fmt(v):
    if v is None:
        return "–"
    if isinstance(v, float):
        return f"{v:.4f}" if abs(v) < 100 else f"{v:.1f}"
    return str(v)


def _table(variants: dict, metrics=TABLE_METRICS):
    cols = [m for m in metrics if any(m in r for r in variants.values())]
    lines = ["| variant | " + " | ".join(cols) + " |",
             "|---|" + "---|" * len(cols)]
    for name, r in variants.items():
        lines.append(f"| {name} | " + " | ".join(_fmt(r.get(c)) for c in cols) + " |")
    return "\n".join(lines)


def to_markdown(report: dict) -> str:
    meta = report["meta"]
    out = [f"# Recommender evaluation — {meta['timestamp']}", ""]
    out.append(f"- label: `{meta.get('label') or '-'}`, seed {meta['seed']}, "
               f"test users {meta['test_users']}, catalog {meta['catalog_size']} movies, "
               f"collab-covered {meta['collab_movies']} movies")
    out.append("")
    titles = {
        "personalised": "Personalised (leave-one-out, recommend_for_user)",
        "item_to_item": "Item-to-item (anchor = liked movie, target = held-out liked movie)",
        "collection":   "Collection ground truth (anchor in a TMDB collection, targets = other members)",
        "collab_weight_grid": "Collab weight grid (item-to-item)",
        "collab_weight_grid_collection": "Collab weight grid (collection ground truth)",
    }
    for key, title in titles.items():
        if key in report["protocols"]:
            out += [f"## {title}", "", _table(report["protocols"][key]), ""]
    if "filters" in report["protocols"]:
        out += ["## Filter compliance", "",
                "| case | discover satisfaction | discover returned | anchored satisfaction |",
                "|---|---|---|---|"]
        for name, r in report["protocols"]["filters"].items():
            out.append(f"| {name} | {_fmt(r['discover_satisfaction'])} | {r['discover_returned']} "
                       f"| {_fmt(r['anchored_satisfaction'])} |")
        out.append("")
    return "\n".join(out)


def save_report(report: dict, label: str = None) -> Path:
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    name = f"{stamp}-{label}" if label else stamp
    json_path = REPORTS_DIR / f"{name}.json"
    json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    (REPORTS_DIR / f"{name}.md").write_text(to_markdown(report), encoding="utf-8")
    shutil.copyfile(json_path, REPORTS_DIR / "latest.json")
    return json_path


def compare(old: dict, new: dict, show_unchanged: bool = False) -> str:
    """Markdown delta table for every variant/metric present in both runs (changed rows only)."""
    lines = ["| protocol | variant | metric | old | new | Δ |", "|---|---|---|---|---|---|"]
    for proto, variants in new["protocols"].items():
        if proto == "filters" or proto not in old["protocols"]:
            continue
        for vname, metrics in variants.items():
            old_m = old["protocols"][proto].get(vname)
            if not old_m:
                continue
            for m in TABLE_METRICS:
                a, b = old_m.get(m), metrics.get(m)
                if a is None or b is None:
                    continue
                d = b - a
                if abs(d) < 1e-9 and not show_unchanged:
                    continue
                if m.startswith("latency") and abs(d) < 1.0 and not show_unchanged:
                    continue   # sub-millisecond latency noise
                better = (d < 0) if m in LOWER_IS_BETTER else (d > 0)
                arrow = "" if abs(d) < 1e-9 else ("▲" if better else "▼")
                lines.append(f"| {proto} | {vname} | {m} | {_fmt(a)} | {_fmt(b)} | {d:+.4f} {arrow} |")
    return "\n".join(lines)


def load(path) -> dict:
    return json.loads(Path(path).read_text(encoding="utf-8"))
