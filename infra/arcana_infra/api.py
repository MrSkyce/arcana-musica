from pathlib import Path

from aws_cdk import Duration, RemovalPolicy
from aws_cdk import aws_apigatewayv2 as apigw
from aws_cdk import aws_lambda as lambda_
from aws_cdk import aws_logs as logs
from aws_cdk.aws_apigatewayv2_authorizers import HttpJwtAuthorizer
from aws_cdk.aws_apigatewayv2_integrations import HttpLambdaIntegration
from constructs import Construct

from arcana_infra.auth import Auth

BACKEND_SOURCE = Path(__file__).parents[2] / "backend" / "src"


class Api(Construct):
    def __init__(self, scope: Construct, construct_id: str, auth: Auth, region: str) -> None:
        super().__init__(scope, construct_id)

        function = lambda_.Function(
            self,
            "Function",
            runtime=lambda_.Runtime.PYTHON_3_14,
            architecture=lambda_.Architecture.ARM_64,
            handler="arcana_musica.handlers.api.handler",
            code=lambda_.Code.from_asset(str(BACKEND_SOURCE), exclude=["**/__pycache__"]),
            memory_size=512,
            timeout=Duration.seconds(10),
            log_group=logs.LogGroup(
                self,
                "Logs",
                retention=logs.RetentionDays.ONE_MONTH,
                removal_policy=RemovalPolicy.DESTROY,
            ),
        )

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
        self.http_api.add_routes(
            path="/api/me",
            methods=[apigw.HttpMethod.GET],
            integration=HttpLambdaIntegration("Integration", function),
        )
        self.origin_domain = f"{self.http_api.api_id}.execute-api.{region}.amazonaws.com"
