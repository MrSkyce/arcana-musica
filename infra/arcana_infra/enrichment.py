from aws_cdk import Duration
from aws_cdk import aws_dynamodb as dynamodb
from aws_cdk import aws_lambda_event_sources as sources
from aws_cdk import aws_sqs as sqs
from constructs import Construct

from arcana_infra.functions import TOKEN_PARAMETER, USER_AGENT, BackendFunction, grant_token

MAX_ATTEMPTS = 3


class Enrichment(Construct):
    """Completes artists in the background, one task at a time."""

    def __init__(self, scope: Construct, construct_id: str, table: dynamodb.ITableV2) -> None:
        super().__init__(scope, construct_id)

        failed = sqs.Queue(
            self, "Failed", fifo=True, retention_period=Duration.days(14), enforce_ssl=True
        )
        self.queue = sqs.Queue(
            self,
            "Tasks",
            fifo=True,
            enforce_ssl=True,
            # Also the delay before a failed task is tried again.
            visibility_timeout=Duration.minutes(5),
            dead_letter_queue=sqs.DeadLetterQueue(queue=failed, max_receive_count=MAX_ATTEMPTS),
        )
        function = BackendFunction(
            self,
            "Function",
            "enrich",
            timeout=Duration.minutes(4),
            environment={
                "TABLE_NAME": table.table_name,
                "QUEUE_URL": self.queue.queue_url,
                "LISTENBRAINZ_TOKEN_PARAMETER": TOKEN_PARAMETER,
                "USER_AGENT": USER_AGENT,
            },
        )
        table.grant_read_write_data(function)
        self.queue.grant_send_messages(function)
        grant_token(function)
        function.add_event_source(sources.SqsEventSource(self.queue, batch_size=1))
