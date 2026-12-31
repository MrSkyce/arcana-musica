from pathlib import Path

import pytest
from aws_cdk import App
from aws_cdk.assertions import Template

from arcana_infra.app import build_app
from arcana_infra.config import Config

CONFIG = Config(
    app_domain="music.apps.example.com",
    dns_zone_name="apps.example.com",
    dns_zone_id="Z0000000EXAMPLE",
    budget_limit_usd=10,
    budget_email="me@example.com",
    listenbrainz_user="someone",
)


@pytest.fixture(scope="session")
def app(tmp_path_factory: pytest.TempPathFactory) -> App:
    dist: Path = tmp_path_factory.mktemp("dist")
    (dist / "index.html").write_text("<!doctype html>")
    return build_app(CONFIG, dist)


@pytest.fixture(scope="session")
def templates(app: App) -> dict[str, Template]:
    names = ["ArcanaMusicaData", "ArcanaMusicaCertificate", "ArcanaMusicaApp"]
    return {name: Template.from_stack(app.node.find_child(name)) for name in names}  # type: ignore[arg-type]


@pytest.fixture(scope="session")
def data(templates: dict[str, Template]) -> Template:
    return templates["ArcanaMusicaData"]


@pytest.fixture(scope="session")
def certificate(templates: dict[str, Template]) -> Template:
    return templates["ArcanaMusicaCertificate"]


@pytest.fixture(scope="session")
def web_app(templates: dict[str, Template]) -> Template:
    return templates["ArcanaMusicaApp"]
