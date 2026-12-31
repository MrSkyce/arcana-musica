from typing import Any

from aws_cdk import Stack
from aws_cdk import aws_certificatemanager as acm
from aws_cdk import aws_route53 as route53
from constructs import Construct

from arcana_infra.config import Config


class CertificateStack(Stack):
    """TLS certificate, in us-east-1 because CloudFront only reads it there."""

    def __init__(self, scope: Construct, construct_id: str, config: Config, **kwargs: Any) -> None:
        super().__init__(scope, construct_id, **kwargs)

        zone = route53.HostedZone.from_hosted_zone_attributes(
            self, "Zone", hosted_zone_id=config.dns_zone_id, zone_name=config.dns_zone_name
        )
        self.certificate = acm.Certificate(
            self,
            "Certificate",
            domain_name=config.app_domain,
            validation=acm.CertificateValidation.from_dns(zone),
        )
