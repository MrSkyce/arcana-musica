import type { Band, BandLink, Constellation, Part } from './api';

const { compare } = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
const byName = (a: Band, b: Band) => compare(a.name, b.name);

/** A link seen from one of its bands. */
export interface Neighbour {
  band: Band;
  link: BandLink;
  musicians: { name: string; here: Part; there: Part }[];
}

export type Selection =
  | { kind: 'band'; band: Band; neighbours: Neighbour[] }
  | { kind: 'link'; band: Band; neighbour: Neighbour };

export const linkId = ({ source, target }: BandLink) => `${source}~${target}`;

/**
 * Only the bands of these styles, and the links between them. The styles of the side
 * projects are unknown: they follow the bands that they are linked to.
 */
export function filterStyles(graph: Constellation, styles: string[]): Constellation {
  if (styles.length === 0) return graph;
  const chosen = new Set(
    graph.nodes
      .filter((band) => !band.side && band.genres.some((genre) => styles.includes(genre)))
      .map(({ id }) => id),
  );
  const side = new Set(graph.nodes.filter((band) => band.side).map(({ id }) => id));
  const links = graph.links.filter(({ source, target }) =>
    [source, target].every((id) => chosen.has(id) || side.has(id)),
  );
  const linked = new Set(links.flatMap(({ source, target }) => [source, target]));
  return {
    ...graph,
    nodes: graph.nodes.filter(({ id, side }) => (side ? linked.has(id) : chosen.has(id))),
    links,
  };
}

/** With the number of bands of each style. */
export function countStyles(graph: Constellation): [string, number][] {
  const counts = new Map<string, number>();
  for (const genre of graph.nodes.flatMap(({ genres }) => genres)) {
    counts.set(genre, (counts.get(genre) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => compare(a, b));
}

/** The bands by name, with the ones that each of them is linked to. */
export function neighbourhoods({ nodes, links }: Constellation): Map<string, Neighbour[]> {
  const bands = new Map(nodes.map((band) => [band.id, band]));
  const found = new Map([...nodes].sort(byName).map(({ id }) => [id, [] as Neighbour[]]));
  for (const link of links) {
    const [source, target] = [bands.get(link.source), bands.get(link.target)];
    if (!source || !target) continue;
    found.get(source.id)?.push({
      band: target,
      link,
      musicians: link.musicians.map(({ name, source, target }) => ({
        name,
        here: source,
        there: target,
      })),
    });
    found.get(target.id)?.push({
      band: source,
      link,
      musicians: link.musicians.map(({ name, source, target }) => ({
        name,
        here: target,
        there: source,
      })),
    });
  }
  for (const neighbours of found.values()) neighbours.sort((a, b) => byName(a.band, b.band));
  return found;
}

/** What an identifier designates: a band, or a link. Undefined when it is not shown. */
export function select(
  graph: Constellation,
  neighbours: Map<string, Neighbour[]>,
  id: string,
): Selection | undefined {
  const [source] = id.split('~');
  const band = graph.nodes.find((node) => node.id === source);
  if (!band) return undefined;
  const around = neighbours.get(band.id) ?? [];
  if (id === band.id) return { kind: 'band', band, neighbours: around };
  const neighbour = around.find(({ link }) => linkId(link) === id);
  return neighbour && { kind: 'link', band, neighbour };
}
