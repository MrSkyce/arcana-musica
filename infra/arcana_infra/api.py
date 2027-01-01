from aws_cdk import Duration
from aws_cdk import aws_apigatewayv2 as apigw
from aws_cdk import aws_dynamodb as dynamodb
from aws_cdk.aws_apigatewayv2_authorizers import HttpJwtAuthorizer
from aws_cdk.aws_apigatewayv2_integrations import HttpLambdaIntegration
from constructs import Construct

from arcana_infra.auth import Auth
from arcana_infra.enrichment import Enrichment
from arcana_infra.functions import USER_AGENT, BackendFunction
from arcana_infra.sync import Sync

GET, POST, PUT = apigw.HttpMethod.GET, apigw.HttpMethod.POST, apigw.HttpMethod.PUT
PATCH, DELETE = apigw.HttpMethod.PATCH, apigw.HttpMethod.DELETE
ROUTES = [
    (GET, "/api/me"),
    (GET, "/api/listens"),
    (GET, "/api/listens/unmatched"),
    (GET, "/api/artists/{id}"),
    (POST, "/api/artists/{id}/refresh"),
    (GET, "/api/albums/{id}/tracks"),
    (GET, "/api/tracks/suggestions"),
    (GET, "/api/corrections"),
    (PUT, "/api/corrections"),
    (DELETE, "/api/corrections"),
    (PUT, "/api/erasures"),
    (DELETE, "/api/listens"),
    (GET, "/api/library"),
    (GET, "/api/library/{kind}/{id}"),
    (PATCH, "/api/library/{kind}/{id}"),
    (POST, "/api/library/albums"),
    (POST, "/api/library/albums/{id}/listens"),
    (POST, "/api/library/albums/{id}/attachment"),
    (GET, "/api/tags"),
    (GET, "/api/genres"),
    (PUT, "/api/genres"),
    (GET, "/api/constellation"),
    (GET, "/api/discovery"),
    (PUT, "/api/discovery/artists/{id}"),
    (GET, "/api/search"),
    (GET, "/api/updates"),
    (GET, "/api/sync"),
    (POST, "/api/sync"),
    (POST, "/api/imports/takeout"),
]


class Api(Construct):
    def __init__(
        self,
        scope: Construct,
        construct_id: str,
        *,
        auth: Auth,
        table: dynamodb.ITableV2,
        sync: Sync,
        enrichment: Enrichment,
        region: str,
    ) -> None:
        super().__init__(scope, construct_id)

        function = BackendFunction(
            self,
            "Function",
            "api",
            timeout=Duration.seconds(29),
            # A full processor: most of the time goes to decoding what the table returns.
            memory=1769,
            environment={
                "TABLE_NAME": table.table_name,
                "SYNC_FUNCTION_NAME": sync.function.function_name,
                "QUEUE_URL": enrichment.queue.queue_url,
                "USER_AGENT": USER_AGENT,
            },
        )
        table.grant_read_write_data(function)
        sync.function.grant_invoke(function)
        # Also allows to read how many tasks wait.
        enrichment.queue.grant_send_messages(function)

        self.http_api = apigw.HttpApi(
            self,
            "HttpApi",
            create_default_stage=False,
            default_authorizer=HttpJwtAuthorizer(
                "Jwt",
                f"https://cognito-idp.{region}.amazonaws.com/{auth.user_pool.user_pool_id}",
                jwt_audience=[auth.client.user_pool_client_id],
            ),
            # Only access tokens carry scopes: this rejects ID tokens.
            default_authorization_scopes=["openid"],
        )
        self.http_api.add_stage(
            "DefaultStage",
            stage_name="$default",
            auto_deploy=True,
            throttle=apigw.ThrottleSettings(rate_limit=20, burst_limit=40),
        )
        integration = HttpLambdaIntegration("Integration", function)
        for method, path in ROUTES:
            self.http_api.add_routes(path=path, methods=[method], integration=integration)
        self.origin_domain = f"{self.http_api.api_id}.execute-api.{region}.amazonaws.com"
