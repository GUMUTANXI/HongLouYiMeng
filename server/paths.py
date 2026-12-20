"""本地资源和用户数据路径。"""
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = APP_DIR / "data"
WEB_DIST = APP_DIR / "web" / "dist"
RUNS_DIR = APP_DIR / "runs"
ENV_FILE = APP_DIR / ".env"
