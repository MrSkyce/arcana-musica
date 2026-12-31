from pathlib import Path
from typing import Any

from aws_cdk import CfnOutput, Stack
from aws_cdk import aws_budgets as budgets
from aws_cdk import aws_certificatemanager as acm
from aws_cdk import aws_dynamodb as dynamodb
from constructs import Construct

from arcana_infra.api import Api
from arcana_infra.auth import Auth
from arcana_infra.config import Config
from arcana_infra.enrichment import Enrichment
from arcana_infra.sync import Sync
from arcana_infra.web import Web

PROJECT_TAG = ("project", "arcana-musica")


class AppStack(Stack):
    """Everything that can be rebuilt: login, API, website, budget alert."""

    def __init__(
        self,
        scope: Construct,
        construct_id: str,
        *,
        config: Config,
        certificate: acm.ICertificate,
        table: dynamodb.ITableV2,
        frontend_dist: Path,
        **kwargs: Any,
    ) -> None:
        super().__init__(scope, construct_id, **kwargs)

        auth = Auth(self, "Auth", config, self.region)
        enrichment = Enrichment(self, "Enrichment", table)
        sync = Sync(self, "Sync", config, table, enrichment)
        api = Api(
            self,
            "Api",
            auth=auth,
            table=table,
            sync=sync,
            enrichment=enrichment,
            region=self.region,
        )
        Web(
            self,
            "Web",
            config=config,
            certificate=certificate,
            auth=auth,
            api=api,
            frontend_dist=frontend_dist,
        )
        self._add_budget(config)
        CfnOutput(self, "UserPoolId", value=auth.user_pool.user_pool_id)

    def _add_budget(self, config: Config) -> None:
        # The account hosts other projects: only count what carries our tag.
        key, value = PROJECT_TAG
        subscriber = budgets.CfnBudget.SubscriberProperty(
            subscription_type="EMAIL", address=config.budget_email
        )
        budgets.CfnBudget(
            self,
            "Budget",
            budget=budgets.CfnBudget.BudgetDataProperty(
                budget_type="COST",
                time_unit="MONTHLY",
                budget_limit=budgets.CfnBudget.SpendProperty(
                    amount=config.budget_limit_usd, unit="USD"
                ),
                cost_filters={"TagKeyValue": [f"user:{key}${value}"]},
            ),
            notifications_with_subscribers=[
                budgets.CfnBudget.NotificationWithSubscribersProperty(
                    notification=budgets.CfnBudget.NotificationProperty(
                        comparison_operator="GREATER_THAN",
                        notification_type=notification_type,
                        threshold=threshold,
                        threshold_type="PERCENTAGE",
                    ),
                    subscribers=[subscriber],
                )
                for notification_type, threshold in [("ACTUAL", 80), ("FORECASTED", 100)]
            ],
        )
