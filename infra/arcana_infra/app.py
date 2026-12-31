from pathlib import Path

from aws_cdk import App, Environment, Tags

from arcana_infra.app_stack import PROJECT_TAG, AppStack
from arcana_infra.certificate_stack import CertificateStack
from arcana_infra.config import Config
from arcana_infra.data_stack import DataStack

REGION = "eu-west-3"
CERTIFICATE_REGION = "us-east-1"


def build_app(config: Config, frontend_dist: Path, account: str | None = None) -> App:
    app = App()
    env = Environment(account=account, region=REGION)

    data = DataStack(app, "ArcanaMusicaData", env=env)
    certificate = CertificateStack(
        app,
        "ArcanaMusicaCertificate",
        config=config,
        env=Environment(account=account, region=CERTIFICATE_REGION),
        cross_region_references=True,
    )
    AppStack(
        app,
        "ArcanaMusicaApp",
        config=config,
        certificate=certificate.certificate,
        table=data.table,
        frontend_dist=frontend_dist,
        env=env,
        cross_region_references=True,
    )
    Tags.of(app).add(*PROJECT_TAG)
    return app
