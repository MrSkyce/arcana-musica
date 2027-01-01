import cytoscape, {
  type Core,
  type EdgeCollection,
  type NodeCollection,
  type StylesheetJson,
} from 'cytoscape';
import { useEffect, useMemo, useRef } from 'react';

import { useStep } from '../ui/trail';
import type { Constellation } from './api';
import { place } from './layout';
import { linkId } from './model';
import { chooseNames, CLOSE_ENOUGH, NAME_SIZE, shorten } from './names';

interface Props {
  graph: Constellation;
  selected: string;
  onSelect: (id: string) => void;
}

const VIEW = 'map-view';

interface View {
  bands: string;
  zoom: number;
  pan: { x: number; y: number };
}

const PADDING = 24;
const ZOOM_STEP = 1.5;
const CLOSEST = 1.2;
const MOST_LINKS = 25;
const NAMES_DELAY = 80;

function readStyle(element: HTMLElement): StylesheetJson {
  const styles = getComputedStyle(element);
  const color = (name: string) => styles.getPropertyValue(`--${name}`).trim() || '#888';
  return [
    {
      selector: 'node',
      style: {
        width: 'data(size)',
        height: 'data(size)',
        color: color('text'),
        'background-color': color('accent'),
        'font-family': 'system-ui, sans-serif',
        'text-valign': 'bottom',
        'text-margin-y': 3,
        'text-outline-color': color('background'),
      },
    },
    {
      selector: 'node.named',
      style: {
        label: 'data(name)',
        'font-size': 'data(font)',
        'text-outline-width': 'data(outline)',
      },
    },
    {
      selector: 'node.alone',
      style: { 'background-color': color('muted'), 'background-opacity': 0.6 },
    },
    {
      selector: 'node.side',
      style: {
        'background-color': color('background'),
        'border-color': color('muted'),
        'border-width': 1.5,
        color: color('muted'),
      },
    },
    {
      selector: 'edge',
      style: {
        width: 'data(width)',
        'line-color': color('muted'),
        'line-opacity': 0.6,
        // Straight lines without arrow: the quickest to draw.
        'curve-style': 'haystack',
      },
    },
    { selector: 'edge.side', style: { 'line-style': 'dashed', 'line-opacity': 0.4 } },
    { selector: '.faded', style: { opacity: 0.15 } },
    { selector: 'edge.near', style: { 'line-color': color('accent'), 'line-opacity': 1 } },
    { selector: 'node.chosen', style: { 'border-color': color('text'), 'border-width': 3 } },
  ];
}

function elements({ nodes, links }: Constellation) {
  const points = place({ nodes, links, pending: 0 });
  const degrees = new Map<string, number>();
  for (const { source, target } of links) {
    for (const id of [source, target]) degrees.set(id, (degrees.get(id) ?? 0) + 1);
  }
  const side = new Set(nodes.filter((band) => band.side).map(({ id }) => id));
  return {
    nodes: nodes.map(({ id, name }) => {
      const degree = degrees.get(id) ?? 0;
      const weight = side.has(id) ? 0 : Math.sqrt(Math.min(degree, MOST_LINKS));
      return {
        data: {
          id,
          name: shorten(name),
          size: 8 + 5 * weight,
          weight,
          font: NAME_SIZE,
          outline: 2,
        },
        classes: side.has(id) ? 'side' : degree === 0 ? 'alone' : '',
        position: points.get(id) ?? { x: 0, y: 0 },
        // A finger moves the map, wherever it starts.
        pannable: true,
      };
    }),
    edges: links.map((link) => ({
      data: {
        id: linkId(link),
        source: link.source,
        target: link.target,
        width: 1.5 + 2 * (Math.min(link.musicians.length, 5) - 1 || 0),
      },
      classes: side.has(link.target) ? 'side' : '',
    })),
  };
}

/** Every band when they can all be named, or the linked ones: the others are around. */
function fit(cy: Core) {
  const show = (nodes: NodeCollection) => {
    cy.fit(nodes, PADDING);
    if (cy.zoom() > CLOSEST) cy.zoom(CLOSEST).center(nodes);
  };
  show(cy.nodes());
  const linked = cy.edges().connectedNodes();
  if (cy.zoom() < CLOSE_ENOUGH && linked.nonempty()) show(linked);
}

function highlight(cy: Core, selected: string) {
  cy.batch(() => {
    cy.elements().removeClass('faded near chosen');
    const chosen = cy.getElementById(selected);
    if (chosen.empty()) return;
    const ends = (chosen.filter('edge') as EdgeCollection).connectedNodes();
    const near = chosen.closedNeighborhood().union(ends);
    cy.elements().not(near).addClass('faded');
    near.addClass('near');
    chosen.addClass('chosen');
  });
}

/** Names what fits, at the same size whatever the zoom. The selection comes first. */
function writeNames(cy: Core) {
  const zoom = cy.zoom();
  const names = chooseNames(
    cy.nodes().map((node) => ({
      id: node.id(),
      name: node.data('name') as string,
      weight:
        (node.data('weight') as number) +
        (node.hasClass('near') ? 100 : 0) +
        (node.hasClass('chosen') ? 100 : 0),
      at: node.position(),
      size: node.data('size') as number,
    })),
    zoom,
  );
  cy.batch(() => {
    cy.nodes().forEach((node) => {
      const named = names.has(node.id());
      node.toggleClass('named', named);
      if (named) node.data({ font: NAME_SIZE / zoom, outline: 2 / zoom });
    });
  });
}

export default function Graph({ graph, selected, onSelect }: Props) {
  const { kept } = useStep();
  const container = useRef<HTMLDivElement>(null);
  const drawn = useRef<Core>(null);
  const placed = useMemo(() => elements(graph), [graph]);
  const select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!container.current) return;
    const cy = cytoscape({
      container: container.current,
      elements: placed,
      layout: { name: 'preset', fit: false },
      style: readStyle(container.current),
      // Moves a picture of the map during a gesture, then draws it again: slow phones follow.
      textureOnViewport: true,
      minZoom: 0.05,
      maxZoom: 4,
      autoungrabify: true,
      boxSelectionEnabled: false,
      autounselectify: true,
    });
    cy.on('tap', (event) => {
      const target = event.target as Core | { id: () => string };
      select.current(target === cy ? '' : (target as { id: () => string }).id());
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    cy.on('zoom', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        writeNames(cy);
      }, NAMES_DELAY);
    });
    // The same map, drawn again: back on the screen, for instance.
    const bands = placed.nodes.map(({ data }) => data.id).join();
    const view = kept.get(VIEW) as View | undefined;
    if (view?.bands === bands) cy.viewport(view);
    else fit(cy);
    drawn.current = cy;
    return () => {
      clearTimeout(timer);
      kept.set(VIEW, { bands, zoom: cy.zoom(), pan: { ...cy.pan() } } satisfies View);
      cy.destroy();
      drawn.current = null;
    };
  }, [placed, kept]);

  useEffect(() => {
    if (!drawn.current) return;
    highlight(drawn.current, selected);
    writeNames(drawn.current);
  }, [placed, selected]);

  const zoom = (factor: number) => {
    const cy = drawn.current;
    cy?.zoom({
      level: cy.zoom() * factor,
      renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
    });
  };

  return (
    <div className="graph">
      {/* Cytoscape would add a style element, which the security policy forbids: it does not
          when it finds this identifier. Its only rule is in our style sheet. */}
      <span id="__________cytoscape_stylesheet" hidden />
      <div
        ref={container}
        className="graph-canvas"
        role="img"
        aria-label={`Graphe de ${String(graph.nodes.length)} groupes et ${String(graph.links.length)} liens. La vue en liste donne les mêmes liens.`}
      />
      <div className="graph-actions">
        <button
          type="button"
          aria-label="Zoomer"
          onClick={() => {
            zoom(ZOOM_STEP);
          }}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Dézoomer"
          onClick={() => {
            zoom(1 / ZOOM_STEP);
          }}
        >
          −
        </button>
        <button
          type="button"
          aria-label="Recentrer"
          onClick={() => {
            if (drawn.current) fit(drawn.current);
          }}
        >
          ⌂
        </button>
      </div>
    </div>
  );
}
