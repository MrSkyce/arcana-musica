from aws_cdk import Stack


class DataStack(Stack):
    """User data. Never destroyed: everything else can be rebuilt, this cannot."""
