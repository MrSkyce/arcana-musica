import { useState } from 'react';

import { count } from '../ui/format';
import type { Constellation } from './api';
import { BandName, Neighbours } from './Details';
import type { Neighbour } from './model';

const PAGE_SIZE = 50;

/** The same links as the graph, for a screen reader or a search in the page. */
export function LinkList({
  graph,
  neighbours,
}: {
  graph: Constellation;
  neighbours: Map<string, Neighbour[]>;
}) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const bands = new Map(graph.nodes.map((band) => [band.id, band]));
  // The side projects are named with the bands of the library that they are linked to.
  const rows = [...neighbours].flatMap(([id, around]) => {
    const band = bands.get(id);
    return band && !band.side ? [{ band, around }] : [];
  });
  const linked = rows.filter(({ around }) => around.length > 0);
  const alone = rows.filter(({ around }) => around.length === 0);
  return (
    <>
      <ul className="constellation-list">
        {linked.slice(0, limit).map(({ band, around }) => (
          <li key={band.id}>
            <h2>
              <BandName band={band} />
            </h2>
            <Neighbours neighbours={around} />
          </li>
        ))}
      </ul>
      {linked.length > limit && (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setLimit(limit + PAGE_SIZE);
          }}
        >
          Afficher la suite
        </button>
      )}
      {alone.length > 0 && (
        <details>
          <summary>
            {count(alone.length, 'groupe sans lien connu', 'groupes sans lien connu')}
          </summary>
          <ul className="links">
            {alone.map(({ band }) => (
              <li key={band.id}>
                <BandName band={band} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
