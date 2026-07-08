import logging
import sys
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass

# ── Resolve log directory relative to project root ────────────
LOGS_DIR = Path(__file__).resolve().parent.parent.parent / "logs"
LOGS_DIR.mkdir(exist_ok=True)

log_file = LOGS_DIR / "pipeline.log"

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    handlers=[
        logging.FileHandler(log_file, encoding="utf-8"),
    ]
)

logger = logging.getLogger("pipeline")


def log(msg: str):
    """Print to terminal + save to log file."""
    print(msg)
    logger.info(msg)


def log_warn(msg: str):
    """Print warning to terminal + save to log file."""
    print(f"⚠️  {msg}")
    logger.warning(msg)


def log_error(msg: str):
    """Print error to terminal + save to log file."""
    print(f"❌  {msg}")
    logger.error(msg)