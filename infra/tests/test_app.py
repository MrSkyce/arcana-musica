from arcana_infra.app import REGION, build_app


def test_app_synthesizes_in_the_expected_region() -> None:
    stacks = build_app().synth().stacks

    assert [stack.stack_name for stack in stacks] == ["ArcanaMusicaData"]
    assert {stack.environment.region for stack in stacks} == {REGION}
