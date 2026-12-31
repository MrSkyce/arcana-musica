from aws_cdk import Duration
from aws_cdk import aws_dynamodb as dynamodb
from aws_cdk import aws_scheduler as scheduler
from aws_cdk import aws_scheduler_targets as targets
from aws_cdk import aws_ssm as ssm
from constructs import Construct

from arcana_infra.config import Config
from arcana_infra.functions import BackendFunction

# Created by hand, see docs/deploiement.md: a secret never goes through CDK.
TOKEN_PARAMETER = "/arcana-musica/listenbrainz-token"  # noqa: S105
# Lets the services we call know who is calling, as they ask for.
USER_AGENT = "ArcanaMusica/0.1 (https://github.com/MrSkyce/arcana-musica)"


class Sync(Construct):
    """Imports new listens every hour."""

    def __init__(
        self, scope: Construct, construct_id: str, config: Config, table: dynamodb.ITableV2
    ) -> None:
        super().__init__(scope, construct_id)

        self.function = BackendFunction(
            self,
            "Function",
            "sync",
            timeout=Duration.minutes(15),
            # The next hourly run is the retry.
            retry_attempts=0,
            environment={
                "TABLE_NAME": table.table_name,
                "LISTENBRAINZ_USER": config.listenbrainz_user,
                "LISTENBRAINZ_TOKEN_PARAMETER": TOKEN_PARAMETER,
                "USER_AGENT": USER_AGENT,
            },
        )
        table.grant_read_write_data(self.function)
        ssm.StringParameter.from_secure_string_parameter_attributes(
            self, "Token", parameter_name=TOKEN_PARAMETER
        ).grant_read(self.function)

        scheduler.Schedule(
            self,
            "Hourly",
            schedule=scheduler.ScheduleExpression.rate(Duration.hours(1)),
            # Open services ask not to be called by everyone at the same minute.
            time_window=scheduler.TimeWindow.flexible(Duration.minutes(15)),
            target=targets.LambdaInvoke(self.function, retry_attempts=0),
        )
