"""Private settings, read from the environment: this repository is public."""

import hashlib
from collections.abc import Mapping
from dataclasses import dataclass


class ConfigError(Exception):
    """A setting is missing or invalid."""


@dataclass(frozen=True)
class Config:
    app_domain: str
    dns_zone_name: str
    dns_zone_id: str
    budget_limit_usd: float
    budget_email: str
    listenbrainz_user: str

    @property
    def login_prefix(self) -> str:
        """Cognito prefixes are unique across all AWS accounts, hence the suffix."""
        return f"arcana-musica-{hashlib.sha256(self.dns_zone_id.encode()).hexdigest()[:8]}"

    @classmethod
    def from_env(cls, env: Mapping[str, str]) -> Config:
        names = [
            "APP_DOMAIN",
            "DNS_ZONE_NAME",
            "DNS_ZONE_ID",
            "BUDGET_LIMIT_USD",
            "BUDGET_EMAIL",
            "LISTENBRAINZ_USER",
        ]
        values = {name: env.get(name, "").strip() for name in names}
        if missing := [name for name, value in values.items() if not value]:
            raise ConfigError(f"Missing settings: {', '.join(missing)}. See .env.example.")

        if not values["APP_DOMAIN"].endswith(f".{values['DNS_ZONE_NAME']}"):
            raise ConfigError("APP_DOMAIN must be a subdomain of DNS_ZONE_NAME.")

        try:
            budget = float(values["BUDGET_LIMIT_USD"])
        except ValueError:
            budget = 0
        if not 0 < budget < float("inf"):
            raise ConfigError("BUDGET_LIMIT_USD must be a positive number.")

        return cls(
            app_domain=values["APP_DOMAIN"],
            dns_zone_name=values["DNS_ZONE_NAME"],
            dns_zone_id=values["DNS_ZONE_ID"],
            budget_limit_usd=budget,
            budget_email=values["BUDGET_EMAIL"],
            listenbrainz_user=values["LISTENBRAINZ_USER"],
        )
