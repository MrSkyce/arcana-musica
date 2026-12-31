from aws_cdk import Duration
from aws_cdk import aws_apigatewayv2 as apigw
from aws_cdk import aws_dynamodb as dynamodb
from aws_cdk.aws_apigatewayv2_authorizers import HttpJwtAuthorizer
from aws_cdk.aws_apigatewayv2_integrations import HttpLambdaIntegration
from constructs import Construct

from arcana_infra.auth import Auth
from arcana_infra.functions import BackendFunction
from arcana_infra.sync import Sync

GET, POST = apigw.HttpMethod.GET, apigw.HttpMethod.POST
ROUTES = [
    (GET, "/api/me"),
    (GET, "/api/listens"),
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
        region: str,
    ) -> None:
        super().__init__(scope, construct_id)

        function = BackendFunction(
            self,
            "Function",
            "api",
            timeout=Duration.seconds(20),
            environment={
                "TABLE_NAME": table.table_name,
                "SYNC_FUNCTION_NAME": sync.function.function_name,
            },
        )
        table.grant_read_write_data(function)
        sync.function.grant_invoke(function)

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
