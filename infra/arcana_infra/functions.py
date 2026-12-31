from pathlib import Path
from typing import Any

from aws_cdk import RemovalPolicy
from aws_cdk import aws_lambda as lambda_
from aws_cdk import aws_logs as logs
from constructs import Construct

BACKEND_SOURCE = Path(__file__).parents[2] / "backend" / "src"


class BackendFunction(lambda_.Function):
    """Runs a handler of the backend package."""

    def __init__(self, scope: Construct, construct_id: str, module: str, **kwargs: Any) -> None:
        super().__init__(
            scope,
            construct_id,
            runtime=lambda_.Runtime.PYTHON_3_14,
            architecture=lambda_.Architecture.ARM_64,
            handler=f"arcana_musica.handlers.{module}.handler",
            code=lambda_.Code.from_asset(str(BACKEND_SOURCE), exclude=["**/__pycache__"]),
            memory_size=512,
            log_group=logs.LogGroup(
                scope,
                "Logs",
                retention=logs.RetentionDays.ONE_MONTH,
                removal_policy=RemovalPolicy.DESTROY,
            ),
            **kwargs,
        )
