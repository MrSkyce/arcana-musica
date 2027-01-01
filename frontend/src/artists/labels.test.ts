import { expect, test } from 'vitest';

import { partName } from './labels';

const roles = (...names: string[]) => partName({ roles: names, periods: [] });

test('names the roles in French, once each', () => {
  expect(roles('membranophone')).toBe('batterie');
  expect(roles('drums (drum set)', 'membranophone', 'hurdy gurdy')).toBe('batterie, vielle à roue');
});

test('shows a role that has no translation as it is', () => {
  expect(roles('theremin', 'constructor')).toBe('theremin, constructor');
});
