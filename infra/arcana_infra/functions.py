from pathlib import Path
from typing import Any

from aws_cdk import RemovalPolicy
from aws_cdk import aws_lambda as lambda_
from aws_cdk import aws_logs as logs
from aws_cdk import aws_ssm as ssm
from constructs import Construct

BACKEND_SOURCE = Path(__file__).parents[2] / "backend" / "src"

# Created by hand, see docs/deploiement.md: a secret never goes through CDK.
TOKEN_PARAMETER = "/arcana-musica/listenbrainz-token"  # noqa: S105
# Lets the services we call know who is calling, as they ask for.
USER_AGENT = "ArcanaMusica/0.1 (https://github.com/MrSkyce/arcana-musica)"


class BackendFunction(lambda_.Function):
    """Runs a handler of the backend package."""

    def __init__(
        self, scope: Construct, construct_id: str, module: str, *, memory: int = 512, **kwargs: Any
    ) -> None:
        super().__init__(
            scope,
            construct_id,
            runtime=lambda_.Runtime.PYTHON_3_14,
            architecture=lambda_.Architecture.ARM_64,
            handler=f"arcana_musica.handlers.{module}.handler",
            code=lambda_.Code.from_asset(str(BACKEND_SOURCE), exclude=["**/__pycache__"]),
            memory_size=memory,
            log_group=logs.LogGroup(
                scope,
                "Logs",
                retention=logs.RetentionDays.ONE_MONTH,
                removal_policy=RemovalPolicy.DESTROY,
            ),
            **kwargs,
        )


def grant_token(function: BackendFunction) -> None:
    ssm.StringParameter.from_secure_string_parameter_attributes(
        function, "Token", parameter_name=TOKEN_PARAMETER
    ).grant_read(function)
