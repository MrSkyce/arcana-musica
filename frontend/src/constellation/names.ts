import type { Point } from './layout';

export interface Label {
  id: string;
  name: string;
  /** The most important ones are named first. */
  weight: number;
  /** The band, without zoom. */
  at: Point;
  size: number;
}

export const NAME_SIZE = 11;
const LONGEST_NAME = 20;
const LETTER_WIDTH = 6;
const HEIGHT = 16;
/** Below this zoom, the names of the bands without weight would only hide the others. */
export const CLOSE_ENOUGH = 0.6;

export const shorten = (name: string) =>
  name.length > LONGEST_NAME ? `${name.slice(0, LONGEST_NAME - 1).trimEnd()}…` : name;

/** The bands that can be named at this zoom without any overlap. Names keep their size. */
export function chooseNames(labels: Label[], zoom: number): Set<string> {
  const chosen = new Set<string>();
  const namesAll = zoom >= CLOSE_ENOUGH || labels.every(({ weight }) => weight === 0);
  const lines = new Map<number, [number, number][]>();
  for (const { id, name, weight, at, size } of [...labels].sort((a, b) => b.weight - a.weight)) {
    if (weight === 0 && !namesAll) continue;
    const half = (shorten(name).length * LETTER_WIDTH) / 2;
    const [from, to] = [at.x * zoom - half, at.x * zoom + half];
    // A name covers one line, or is astride two of them.
    const top = ((at.y + size / 2) * zoom) / HEIGHT;
    const covered = [...new Set([Math.floor(top), Math.ceil(top)])];
    const free = covered.every((line) =>
      (lines.get(line) ?? []).every(([left, right]) => to < left || from > right),
    );
    if (!free) continue;
    chosen.add(id);
    for (const line of covered) lines.set(line, [...(lines.get(line) ?? []), [from, to]]);
  }
  return chosen;
}
