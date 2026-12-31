from aws_cdk import Duration
from aws_cdk import aws_dynamodb as dynamodb
from aws_cdk import aws_scheduler as scheduler
from aws_cdk import aws_scheduler_targets as targets
from constructs import Construct

from arcana_infra.config import Config
from arcana_infra.enrichment import Enrichment
from arcana_infra.functions import TOKEN_PARAMETER, USER_AGENT, BackendFunction, grant_token


class Sync(Construct):
    """Imports new listens every hour."""

    def __init__(
        self,
        scope: Construct,
        construct_id: str,
        config: Config,
        table: dynamodb.ITableV2,
        enrichment: Enrichment,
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
                "QUEUE_URL": enrichment.queue.queue_url,
            },
        )
        table.grant_read_write_data(self.function)
        enrichment.queue.grant_send_messages(self.function)
        grant_token(self.function)

        scheduler.Schedule(
            self,
            "Hourly",
            schedule=scheduler.ScheduleExpression.rate(Duration.hours(1)),
            # Open services ask not to be called by everyone at the same minute.
            time_window=scheduler.TimeWindow.flexible(Duration.minutes(15)),
            target=targets.LambdaInvoke(self.function, retry_attempts=0),
        )
