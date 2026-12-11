"""Point the app at a throwaway database and model registry before anything imports config.settings."""
import os
import tempfile
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="irfan-test-"))
os.environ.setdefault("DATABASE_PATH", str(_TMP / "test.db"))
os.environ.setdefault("ARTIFACTS_ROOT", str(_TMP / "registry"))
os.environ.setdefault("BACKUP_DIR", str(_TMP / "backups"))
os.environ["ADMIN_BOOTSTRAP_EMAIL"] = "boss@example.com"
TEST_TMP = _TMP
