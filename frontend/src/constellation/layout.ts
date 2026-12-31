import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';

import type { Constellation } from './api';

export interface Point {
  x: number;
  y: number;
}

interface Placed extends SimulationNodeDatum {
  id: string;
  /** The room that it needs, with its side projects around it. */
  radius: number;
}

const TICKS = 200;
const BAND_RADIUS = 26;
const SIDE_DISTANCE = 17;
const LINK_LENGTH = 30;
/** Leaves the room of the band itself, at the centre of its side projects. */
const FIRST_RANK = 4;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Evenly around a point, like the seeds of a sunflower. */
function spiral({ x, y }: Point, distance: number, rank: number): Point {
  const [angle, radius] = [rank * GOLDEN_ANGLE, distance * Math.sqrt(rank)];
  return { x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle) };
}

function group<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const known = groups.get(key(item));
    if (known) known.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

/**
 * Places every band. The same graph always gives the same map.
 *
 * Only the place of the linked bands of the library is searched. The side projects, far more
 * numerous, are laid around their band, or between the ones that they link.
 */
export function place({ nodes, links }: Constellation): Map<string, Point> {
  const side = new Set(nodes.filter((band) => band.side).map(({ id }) => id));
  // The library always comes first in a link.
  const inside = links.filter(({ target }) => !side.has(target));
  const outside = group(
    links.filter(({ target }) => side.has(target)),
    ({ target }) => target,
  );
  const ends = [...outside].map(([id, around]) => ({
    id,
    bands: around.map(({ source }) => source).sort(),
  }));
  const bundles = [...group(ends, ({ bands }) => bands.join()).values()];

  const pairs = new Map<string, SimulationLinkDatum<Placed>>();
  const degrees = new Map<string, number>();
  const pull = (source: string, target: string) => {
    if (pairs.has(`${source} ${target}`)) return;
    pairs.set(`${source} ${target}`, { source, target });
    for (const id of [source, target]) degrees.set(id, (degrees.get(id) ?? 0) + 1);
  };
  for (const { source, target } of inside) pull(source, target);
  const rooms = new Map<string, number>();
  for (const [bundle] of bundles) {
    const [first, ...others] = bundle?.bands ?? [];
    // Bands with the same side project come closer.
    if (first) for (const other of others) pull(first, other);
  }
  for (const bundle of bundles) {
    const [first] = bundle;
    const band = first?.bands[0];
    if (band && first.bands.length === 1) {
      rooms.set(band, SIDE_DISTANCE * (Math.sqrt(bundle.length + FIRST_RANK) + 1));
      degrees.set(band, degrees.get(band) ?? 0);
    }
  }

  const placed: Placed[] = nodes
    .filter(({ id }) => degrees.has(id))
    // The first ones start at the centre.
    .sort((a, b) => (degrees.get(b.id) ?? 0) - (degrees.get(a.id) ?? 0))
    .map(({ id }) => ({ id, radius: rooms.get(id) ?? BAND_RADIUS }));
  forceSimulation(placed)
    .stop()
    .force(
      'links',
      forceLink<Placed, SimulationLinkDatum<Placed>>([...pairs.values()])
        .id(({ id }) => id)
        .distance(({ source, target }) =>
          // Both are resolved by then.
          [source as Placed, target as Placed].reduce(
            (sum, { radius }) => sum + radius,
            LINK_LENGTH,
          ),
        ),
    )
    .force('apart', forceManyBody().strength(-140).distanceMax(600).theta(1.2))
    .force('x', forceX().strength(0.06))
    .force('y', forceY().strength(0.045))
    .force(
      'room',
      forceCollide<Placed>(({ radius }) => radius),
    )
    .tick(TICKS);

  const points = new Map<string, Point>();
  let edge = 0;
  for (const { id, radius, x = 0, y = 0 } of placed) {
    points.set(id, { x, y });
    edge = Math.max(edge, Math.hypot(x, y) + radius);
  }
  for (const bundle of bundles) {
    const around = (bundle[0]?.bands ?? []).flatMap((id) => points.get(id) ?? []);
    const middle = {
      x: around.reduce((sum, { x }) => sum + x, 0) / around.length,
      y: around.reduce((sum, { y }) => sum + y, 0) / around.length,
    };
    const first = around.length === 1 ? FIRST_RANK : 0;
    bundle.forEach(({ id }, rank) => {
      points.set(id, spiral(middle, SIDE_DISTANCE, rank + first));
    });
  }
  // The bands without any link surround the others.
  const start = Math.ceil((edge / (2 * BAND_RADIUS)) ** 2) + 1;
  nodes
    .filter(({ id }) => !points.has(id))
    .forEach(({ id }, rank) => {
      points.set(id, spiral({ x: 0, y: 0 }, 2 * BAND_RADIUS, start + rank));
    });
  return points;
}
