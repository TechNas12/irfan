"""
Offline evaluation of the hybrid recommender.

    python run_evaluate.py                         # all protocols, 2000 test users
    python run_evaluate.py --max-users 500 --label baseline
    python run_evaluate.py --compare data/eval_reports/<old>.json
    python run_evaluate.py --protocols collection,filters

The collaborative model is retrained in memory on the train split only, so
held-out ratings never leak into the scores. Content artifacts are read from
the active model version (run run_train.py first). Reports go to data/eval_reports/.
"""
import argparse

from src.ml.evaluation import report as R
from src.ml.evaluation.runner import ALL_PROTOCOLS, evaluate
from src.utils.logger import log


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--protocols", default=",".join(ALL_PROTOCOLS))
    ap.add_argument("--k", default="10,20", help="cut-offs, comma separated")
    ap.add_argument("--max-users", type=int, default=2000)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--label", default=None, help="tag added to the report file name")
    ap.add_argument("--compare", default=None, help="older report JSON to diff against")
    ap.add_argument("--artifacts", default=None, help="artifact folder (default: active model version)")
    args = ap.parse_args()

    rep, path = evaluate(
        content_dir=args.artifacts,
        protocols=[p.strip() for p in args.protocols.split(",") if p.strip()],
        ks=[int(k) for k in args.k.split(",")],
        max_users=args.max_users, seed=args.seed, label=args.label,
    )
    print("\n" + R.to_markdown(rep))
    log(f"\n💾 Report saved to {path} (+ .md, latest.json) in {rep['meta']['elapsed_s']}s")

    if args.compare:
        print("\n## Change vs " + args.compare + "\n")
        print(R.compare(R.load(args.compare), rep))


if __name__ == "__main__":
    main()
