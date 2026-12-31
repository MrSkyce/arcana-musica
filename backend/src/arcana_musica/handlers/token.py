import os

import boto3


def listenbrainz_token() -> str:
    response = boto3.client("ssm").get_parameter(
        Name=os.environ["LISTENBRAINZ_TOKEN_PARAMETER"], WithDecryption=True
    )
    token: str = response["Parameter"]["Value"]
    return token.strip()
