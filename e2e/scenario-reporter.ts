import type { FullConfig, Reporter, Suite } from '@playwright/test/reporter';

/** Lists the scenarios of the specifications that each test covers, once they have run. */
export default class ScenarioReporter implements Reporter {
  private suite?: Suite;

  onBegin(_config: FullConfig, suite: Suite) {
    this.suite = suite;
  }

  onEnd() {
    const lines = (this.suite?.allTests() ?? []).flatMap((test) => [
      `  ${test.outcome() === 'expected' ? '✓' : '✘'} ${test.title}`,
      ...test.annotations
        .filter(({ type }) => type === 'scenario')
        .map(({ description = '' }) => `      ${description}`),
    ]);
    console.log(['', 'Scenarios covered:', ...lines].join('\n'));
  }
}
