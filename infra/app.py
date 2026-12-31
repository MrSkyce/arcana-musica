import os
import sys
from pathlib import Path

from dotenv import load_dotenv

from arcana_infra.app import build_app
from arcana_infra.config import Config, ConfigError

ROOT = Path(__file__).parents[1]
FRONTEND_DIST = ROOT / "frontend" / "dist"

load_dotenv(ROOT / ".env")
try:
    config = Config.from_env(os.environ)
except ConfigError as error:
    sys.exit(f"Configuration error: {error}")
if not (FRONTEND_DIST / "index.html").exists():
    sys.exit("The frontend is not built. Run: npm run build --workspace frontend")

build_app(config, FRONTEND_DIST, account=os.environ.get("CDK_DEFAULT_ACCOUNT")).synth()
