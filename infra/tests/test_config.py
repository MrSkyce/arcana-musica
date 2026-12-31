import pytest

from arcana_infra.config import Config, ConfigError

VALID = {
    "APP_DOMAIN": "music.apps.example.com",
    "DNS_ZONE_NAME": "apps.example.com",
    "DNS_ZONE_ID": "Z0000000EXAMPLE",
    "BUDGET_LIMIT_USD": "10",
    "BUDGET_EMAIL": "me@example.com",
    "LISTENBRAINZ_USER": "someone",
}


def test_reads_valid_settings() -> None:
    config = Config.from_env(VALID)

    assert config.app_domain == "music.apps.example.com"
    assert config.budget_limit_usd == 10


@pytest.mark.parametrize("name", VALID)
def test_names_the_missing_setting(name: str) -> None:
    with pytest.raises(ConfigError, match=name):
        Config.from_env({**VALID, name: " "})


def test_rejects_a_domain_outside_the_zone() -> None:
    with pytest.raises(ConfigError, match="APP_DOMAIN"):
        Config.from_env({**VALID, "APP_DOMAIN": "music.example.org"})


@pytest.mark.parametrize("amount", ["ten", "0", "-5", "nan", "inf"])
def test_rejects_an_invalid_budget(amount: str) -> None:
    with pytest.raises(ConfigError, match="BUDGET_LIMIT_USD"):
        Config.from_env({**VALID, "BUDGET_LIMIT_USD": amount})
