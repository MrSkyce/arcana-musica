import { createContext, use, useEffect, useState } from 'react';
import type { NavigationType } from 'react-router';

/** A screen that was opened, as the user left it. */
export interface Step {
  /** Stays the same when only the filters in the address change. */
  id: number;
  /** Changes with the address: the router gives it back when the user comes back. */
  key: string;
  path: string;
  /** In memory only: forgotten when the application closes or the user signs out. */
  kept: Map<string, unknown>;
}

export interface Trail {
  steps: Step[];
  at: number;
}

interface Place {
  key: string;
  path: string;
}

/** The lists of older screens would fill the memory of a phone. */
const MAX_STEPS = 30;

let lastId = 0;
const open = ({ key, path }: Place): Step => ({ id: ++lastId, key, path, kept: new Map() });
const screen = (path: string) => path.split('?')[0];

export const startTrail = (place: Place): Trail => ({ steps: [open(place)], at: 0 });

/** Follows the history of the browser, which does not tell where "back" leads. */
export function follow({ steps, at }: Trail, place: Place, how: `${NavigationType}`): Trail {
  if (how === 'POP') {
    const known = steps.findIndex(({ key }) => key === place.key);
    return known < 0 ? startTrail(place) : { steps, at: known };
  }
  if (how === 'REPLACE') {
    const current = steps[at];
    const same = current && screen(current.path) === screen(place.path);
    const next = same ? { ...current, ...place } : open(place);
    return { steps: steps.map((step, index) => (index === at ? next : step)), at };
  }
  const followed = [...steps.slice(0, at + 1), open(place)].slice(-MAX_STEPS);
  return { steps: followed, at: followed.length - 1 };
}

export const TrailContext = createContext<Trail | undefined>(undefined);

function useTrail(): Trail {
  const trail = use(TrailContext);
  if (!trail) throw new Error('No trail around this screen');
  return trail;
}

export function useStep(): Step {
  const { steps, at } = useTrail();
  return steps[at] as Step;
}

export function usePreviousStep(): Step | undefined {
  const { steps, at } = useTrail();
  return steps[at - 1];
}

/** A state that is found again when the user comes back to the screen. */
export function useKept<T>(name: string, initial: T) {
  const { kept } = useStep();
  const [value, setValue] = useState(() => (kept.has(name) ? (kept.get(name) as T) : initial));
  useEffect(() => {
    kept.set(name, value);
  }, [kept, name, value]);
  return [value, setValue] as const;
}

const NAME = 'screen-name';

/** Tells how the next screen will name this one. */
export function useScreenName(name: string | undefined) {
  const { kept } = useStep();
  useEffect(() => {
    if (name) kept.set(NAME, name);
  }, [kept, name]);
}

const SCREENS: Record<string, string> = {
  '/ecoutes': 'aux écoutes',
  '/ecoutes/non-reconnues': 'aux écoutes non reconnues',
  '/ecoutes/import': 'à l’import',
  '/ecoutes/correction': 'à la correction',
  '/ecoutes/corrections': 'aux corrections',
  '/bibliotheque': 'à la bibliothèque',
  '/bibliotheque/ajout': 'à l’ajout',
  '/bibliotheque/genres': 'au rangement des genres',
  '/constellation': 'à la constellation',
  '/decouverte': 'à la découverte',
};

/** Completes "Retour". */
export function describeStep({ path, kept }: Pick<Step, 'path' | 'kept'>): string {
  const name = kept.get(NAME);
  if (typeof name === 'string') return `à « ${name} »`;
  return SCREENS[screen(path) ?? ''] ?? 'à la fiche précédente';
}
