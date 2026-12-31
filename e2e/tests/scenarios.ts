import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OPENSPEC = fileURLToPath(new URL('../../openspec', import.meta.url));

/** The specifications in force, and those of the changes in progress. */
function readScenarios(capability: string): Set<string> {
  const changes = readdirSync(`${OPENSPEC}/changes`)
    .filter((name) => name !== 'archive')
    .map((name) => `changes/${name}/specs`);
  const files = ['specs', ...changes]
    .map((folder) => `${OPENSPEC}/${folder}/${capability}/spec.md`)
    .filter((file) => existsSync(file));
  const text = files.map((file) => readFileSync(file, 'utf8')).join('\n');
  return new Set([...text.matchAll(/^#### Scenario: (.+)$/gm)].map(([, name = '']) => name.trim()));
}

/**
 * Names the OpenSpec scenarios that a test covers, by capability.
 * A name that the specifications do not hold stops the run.
 */
export function covers(scenarios: Record<string, string[]>) {
  const annotation = Object.entries(scenarios).flatMap(([capability, names]) => {
    const known = readScenarios(capability);
    return names.map((name) => {
      if (!known.has(name)) throw new Error(`Unknown scenario: ${capability} › ${name}`);
      return { type: 'scenario', description: `${capability} › ${name}` };
    });
  });
  return { annotation };
}
