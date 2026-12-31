import json
from pathlib import Path

from aws_cdk import Duration, RemovalPolicy
from aws_cdk import aws_certificatemanager as acm
from aws_cdk import aws_cloudfront as cloudfront
from aws_cdk import aws_cloudfront_origins as origins
from aws_cdk import aws_route53 as route53
from aws_cdk import aws_route53_targets as targets
from aws_cdk import aws_s3 as s3
from aws_cdk import aws_s3_deployment as s3_deployment
from constructs import Construct

from arcana_infra.api import Api
from arcana_infra.auth import Auth
from arcana_infra.config import Config

# Sends other host names to the application domain, and application routes to the
# single page. Error pages are not used for this: they would also hide API errors.
VIEWER_REQUEST = """
function handler(event) {
  var request = event.request;
  var domain = %s;
  if (request.headers.host.value !== domain) {
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: { location: { value: 'https://' + domain + request.uri } }
    };
  }
  if (request.uri.split('/').pop().indexOf('.') === -1) {
    request.uri = '/index.html';
  }
  return request;
}
"""

# Cover Art Archive answers with a redirection to the servers of archive.org.
COVERS = "https://coverartarchive.org https://archive.org https://*.archive.org"


class Web(Construct):
    def __init__(
        self,
        scope: Construct,
        construct_id: str,
        *,
        config: Config,
        certificate: acm.ICertificate,
        auth: Auth,
        api: Api,
        frontend_dist: Path,
    ) -> None:
        super().__init__(scope, construct_id)

        bucket = s3.Bucket(
            self,
            "Bucket",
            block_public_access=s3.BlockPublicAccess.BLOCK_ALL,
            enforce_ssl=True,
            removal_policy=RemovalPolicy.DESTROY,
            auto_delete_objects=True,
        )
        headers = self._security_headers(auth.login_url)
        distribution = cloudfront.Distribution(
            self,
            "Distribution",
            domain_names=[config.app_domain],
            certificate=certificate,
            minimum_protocol_version=cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
            http_version=cloudfront.HttpVersion.HTTP2_AND_3,
            price_class=cloudfront.PriceClass.PRICE_CLASS_100,
            default_root_object="index.html",
            default_behavior=cloudfront.BehaviorOptions(
                origin=origins.S3BucketOrigin.with_origin_access_control(bucket),
                viewer_protocol_policy=cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
                response_headers_policy=headers,
                function_associations=[
                    cloudfront.FunctionAssociation(
                        event_type=cloudfront.FunctionEventType.VIEWER_REQUEST,
                        function=cloudfront.Function(
                            self,
                            "ViewerRequest",
                            runtime=cloudfront.FunctionRuntime.JS_2_0,
                            code=cloudfront.FunctionCode.from_inline(
                                VIEWER_REQUEST % json.dumps(config.app_domain)
                            ),
                        ),
                    )
                ],
            ),
            additional_behaviors={
                "/api/*": cloudfront.BehaviorOptions(
                    origin=origins.HttpOrigin(api.origin_domain),
                    viewer_protocol_policy=cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
                    allowed_methods=cloudfront.AllowedMethods.ALLOW_ALL,
                    cache_policy=cloudfront.CachePolicy.CACHING_DISABLED,
                    origin_request_policy=(
                        cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER
                    ),
                    response_headers_policy=headers,
                )
            },
        )

        zone = route53.HostedZone.from_hosted_zone_attributes(
            self, "Zone", hosted_zone_id=config.dns_zone_id, zone_name=config.dns_zone_name
        )
        target = route53.RecordTarget.from_alias(targets.CloudFrontTarget(distribution))
        record_name = f"{config.app_domain}."
        route53.ARecord(self, "Ipv4", zone=zone, record_name=record_name, target=target)
        route53.AaaaRecord(self, "Ipv6", zone=zone, record_name=record_name, target=target)

        # File names under assets/ change with their content, so they never expire.
        # Older ones are kept for pages still open during a deployment.
        assets = s3_deployment.BucketDeployment(
            self,
            "Assets",
            destination_bucket=bucket,
            sources=[s3_deployment.Source.asset(str(frontend_dist))],
            exclude=["*"],
            include=["assets/*"],
            prune=False,
            cache_control=[s3_deployment.CacheControl.from_string("max-age=31536000, immutable")],
        )
        pages = s3_deployment.BucketDeployment(
            self,
            "Pages",
            destination_bucket=bucket,
            sources=[
                s3_deployment.Source.asset(str(frontend_dist)),
                s3_deployment.Source.json_data(
                    "config.json",
                    {"loginUrl": auth.login_url, "clientId": auth.client.user_pool_client_id},
                ),
            ],
            exclude=["assets/*"],
            cache_control=[s3_deployment.CacheControl.no_cache()],
            distribution=distribution,
            distribution_paths=["/*"],
        )
        pages.node.add_dependency(assets)

    def _security_headers(self, login_url: str) -> cloudfront.ResponseHeadersPolicy:
        policy = {
            "default-src": "'none'",
            "script-src": "'self'",
            "style-src": "'self'",
            "img-src": f"'self' data: {COVERS}",
            "manifest-src": "'self'",
            "worker-src": "'self'",
            # The service worker fetches the covers to keep them.
            "connect-src": f"'self' {login_url} {COVERS}",
            "base-uri": "'none'",
            "form-action": "'none'",
            "frame-ancestors": "'none'",
        }
        return cloudfront.ResponseHeadersPolicy(
            self,
            "SecurityHeaders",
            security_headers_behavior=cloudfront.ResponseSecurityHeadersBehavior(
                content_security_policy=cloudfront.ResponseHeadersContentSecurityPolicy(
                    content_security_policy="; ".join(f"{k} {v}" for k, v in policy.items()),
                    override=True,
                ),
                content_type_options=cloudfront.ResponseHeadersContentTypeOptions(override=True),
                frame_options=cloudfront.ResponseHeadersFrameOptions(
                    frame_option=cloudfront.HeadersFrameOption.DENY, override=True
                ),
                referrer_policy=cloudfront.ResponseHeadersReferrerPolicy(
                    referrer_policy=cloudfront.HeadersReferrerPolicy.SAME_ORIGIN, override=True
                ),
                strict_transport_security=cloudfront.ResponseHeadersStrictTransportSecurity(
                    access_control_max_age=Duration.days(365), override=True
                ),
            ),
        )
