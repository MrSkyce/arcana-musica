import json

from aws_cdk import App, Stack
from aws_cdk.assertions import Match, Template

DOMAIN = "music.apps.example.com"
APP_URL = f"https://{DOMAIN}/"


def test_stacks_are_in_the_expected_regions(app: App) -> None:
    stacks = [node for node in app.node.children if isinstance(node, Stack)]

    assert {stack.stack_name: stack.region for stack in stacks} == {
        "ArcanaMusicaData": "eu-west-3",
        "ArcanaMusicaCertificate": "us-east-1",
        "ArcanaMusicaApp": "eu-west-3",
    }


def test_no_stack_manages_the_shared_dns_zone(templates: dict[str, Template]) -> None:
    for template in templates.values():
        template.resource_count_is("AWS::Route53::HostedZone", 0)


def test_user_data_survives_mistakes(app: App, data: Template) -> None:
    stack = app.node.find_child("ArcanaMusicaData")
    assert isinstance(stack, Stack)
    assert stack.termination_protection
    data.has_resource(
        "AWS::DynamoDB::GlobalTable",
        {
            "DeletionPolicy": "Retain",
            "UpdateReplacePolicy": "Retain",
            "Properties": {
                "Replicas": [
                    Match.object_like(
                        {
                            "DeletionProtectionEnabled": True,
                            "PointInTimeRecoverySpecification": {
                                "PointInTimeRecoveryEnabled": True,
                                "RecoveryPeriodInDays": 35,
                            },
                        }
                    )
                ]
            },
        },
    )


def test_certificate_is_validated_in_the_existing_zone(certificate: Template) -> None:
    certificate.has_resource_properties(
        "AWS::CertificateManager::Certificate",
        {
            "DomainName": DOMAIN,
            "ValidationMethod": "DNS",
            "DomainValidationOptions": [{"DomainName": DOMAIN, "HostedZoneId": "Z0000000EXAMPLE"}],
        },
    )


def test_login_requires_totp_and_forbids_sign_up(web_app: Template) -> None:
    web_app.has_resource_properties(
        "AWS::Cognito::UserPool",
        {
            "AdminCreateUserConfig": {"AllowAdminCreateUserOnly": True},
            "MfaConfiguration": "ON",
            "EnabledMfas": ["SOFTWARE_TOKEN_MFA"],
        },
    )


def test_login_client_only_returns_to_the_application(web_app: Template) -> None:
    web_app.resource_count_is("AWS::Cognito::UserPoolClient", 1)
    web_app.has_resource_properties(
        "AWS::Cognito::UserPoolClient",
        {
            "AllowedOAuthFlows": ["code"],
            "CallbackURLs": [APP_URL],
            "LogoutURLs": [APP_URL],
            "GenerateSecret": False,
            "RefreshTokenValidity": 43200,
            "TokenValidityUnits": Match.object_like({"RefreshToken": "minutes"}),
        },
    )


def test_every_route_requires_an_access_token(web_app: Template) -> None:
    routes = web_app.find_resources("AWS::ApiGatewayV2::Route")

    assert routes
    for route in routes.values():
        assert route["Properties"]["AuthorizationType"] == "JWT"
        assert route["Properties"]["AuthorizationScopes"] == ["openid"]


def test_api_is_throttled(web_app: Template) -> None:
    web_app.has_resource_properties(
        "AWS::ApiGatewayV2::Stage",
        {"DefaultRouteSettings": {"ThrottlingRateLimit": 20, "ThrottlingBurstLimit": 40}},
    )


def test_bucket_is_private(web_app: Template) -> None:
    web_app.resource_count_is("AWS::S3::Bucket", 1)
    web_app.has_resource_properties(
        "AWS::S3::Bucket",
        {
            "PublicAccessBlockConfiguration": {
                "BlockPublicAcls": True,
                "BlockPublicPolicy": True,
                "IgnorePublicAcls": True,
                "RestrictPublicBuckets": True,
            }
        },
    )
    policies = json.dumps(web_app.find_resources("AWS::S3::BucketPolicy"))
    assert '"Principal": "*"' not in policies.replace('"Effect": "Deny", "Principal": "*"', "")
    assert "cloudfront.amazonaws.com" in policies


def test_website_uses_the_domain_and_never_caches_the_api(web_app: Template) -> None:
    web_app.has_resource_properties(
        "AWS::CloudFront::Distribution",
        {
            "DistributionConfig": Match.object_like(
                {
                    "Aliases": [DOMAIN],
                    "CacheBehaviors": [
                        Match.object_like(
                            {
                                "PathPattern": "/api/*",
                                "ViewerProtocolPolicy": "https-only",
                                # AWS managed policy: CachingDisabled
                                "CachePolicyId": "4135ea2d-6df8-44a3-9df3-4b5a84be39ad",
                            }
                        )
                    ],
                }
            )
        },
    )
    for record_type in ("A", "AAAA"):
        web_app.has_resource_properties(
            "AWS::Route53::RecordSet", {"Name": f"{DOMAIN}.", "Type": record_type}
        )


def test_pages_forbid_foreign_scripts_and_framing(web_app: Template) -> None:
    policies = web_app.find_resources("AWS::CloudFront::ResponseHeadersPolicy")
    [policy] = policies.values()
    text = json.dumps(policy)

    assert "default-src 'none'" in text
    assert "script-src 'self';" in text
    assert "frame-ancestors 'none'" in text
    assert "unsafe" not in text


def test_budget_only_counts_this_project(web_app: Template) -> None:
    web_app.has_resource_properties(
        "AWS::Budgets::Budget",
        {
            "Budget": Match.object_like(
                {
                    "BudgetLimit": {"Amount": 10, "Unit": "USD"},
                    "CostFilters": {"TagKeyValue": ["user:project$arcana-musica"]},
                }
            )
        },
    )
