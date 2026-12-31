from aws_cdk import App, Environment

from arcana_infra.data_stack import DataStack

REGION = "eu-west-3"


def build_app() -> App:
    app = App()
    DataStack(app, "ArcanaMusicaData", env=Environment(region=REGION))
    return app
