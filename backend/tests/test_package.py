import importlib

import pytest


@pytest.mark.parametrize("name", ["domain", "connectors", "repositories", "handlers"])
def test_package_is_importable(name: str) -> None:
    assert importlib.import_module(f"arcana_musica.{name}").__doc__
