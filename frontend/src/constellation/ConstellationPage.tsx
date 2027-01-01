import { lazy, Suspense, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

import { useApi } from '../api/ApiContext';
import { fetchSorting, type Sorting } from '../genres/api';
import { genresOf, isFamily, isStyle, styleGroups, styleName } from '../genres/families';
import { Option, StyleOptions } from '../genres/StyleOptions';
import { count } from '../ui/format';
import { LoadError } from '../ui/LoadError';
import { useLoad } from '../ui/useLoad';
import { type Constellation, fetchConstellation } from './api';
import { Details } from './Details';
import { LinkList } from './LinkList';
import { filterStyles, neighbourhoods, select } from './model';

// Heavy, and useless on the other screens.
const Graph = lazy(() => import('./Graph'));

export function ConstellationPage() {
  const api = useApi();
  const [query, setQuery] = useSearchParams();
  const side = query.has('projets');
  const load = useCallback(async () => {
    const [graph, sorting] = await Promise.all([fetchConstellation(api, side), fetchSorting(api)]);
    return { side, graph, sorting };
  }, [api, side]);
  const { data, error, reload } = useLoad(load);

  /** In the address, so that going back finds the same view. */
  function change(name: string, values: string[]) {
    setQuery(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(name);
        for (const value of values) next.append(name, value);
        return next;
      },
      { replace: true },
    );
  }

  return (
    <section>
      <h1>Constellation</h1>
      {data && data.graph.nodes.length > 0 && (
        <>
          <label className="choice">
            <input
              type="checkbox"
              checked={side}
              onChange={({ target }) => {
                change('projets', target.checked ? ['1'] : []);
              }}
            />
            Projets parallèles, hors bibliothèque
          </label>
          <View graph={data.graph} sorting={data.sorting} query={query} onChange={change} />
        </>
      )}
      {data?.graph.nodes.length === 0 && (
        <p className="muted">Votre constellation se remplit avec les groupes de la bibliothèque.</p>
      )}
      {error && <LoadError message={error} onRetry={reload} />}
      {!error && data?.side !== side && (
        <p role="status" className="muted">
          Chargement…
        </p>
      )}
    </section>
  );
}

function View({
  graph,
  sorting,
  query,
  onChange,
}: {
  graph: Constellation;
  sorting: Sorting;
  query: URLSearchParams;
  onChange: (name: string, values: string[]) => void;
}) {
  const asList = query.get('vue') === 'liste';
  const selected = query.get('choix') ?? '';
  const key = query.getAll('style').join('\n');
  // An old address may name a style that no longer exists.
  const styles = useMemo(
    () => key.split('\n').filter((style) => isStyle(style, sorting)),
    [key, sorting],
  );
  const groups = useMemo(() => styleGroups(graph.nodes, sorting), [graph, sorting]);
  const last = styles.at(-1);
  const genres =
    last && isFamily(last, sorting)
      ? genresOf(last, graph.nodes, sorting).filter(({ value }) => !styles.includes(value))
      : [];
  const shown = useMemo(() => filterStyles(graph, styles, sorting), [graph, styles, sorting]);
  const neighbours = useMemo(() => neighbourhoods(shown), [shown]);
  const alone = [...neighbours.values()].filter((links) => links.length === 0).length;
  const selection = selected && !asList ? select(shown, neighbours, selected) : undefined;

  return (
    <>
      <div className="filters">
        <label>
          Ajouter un style
          <select
            value=""
            onChange={({ target }) => {
              onChange('style', [...new Set([...styles, target.value])]);
            }}
          >
            <option value="">{styles.length > 0 ? 'Choisir…' : 'Tous les styles'}</option>
            <StyleOptions groups={groups} />
          </select>
        </label>
        {last && genres.length > 0 && (
          <label>
            Genre ({styleName(last, sorting)})
            <select
              value=""
              onChange={({ target }) => {
                // More precise than the family, which would show more bands.
                onChange('style', [...styles.slice(0, -1), target.value]);
              }}
            >
              <option value="">Tous</option>
              {genres.map((style) => (
                <Option key={style.value} style={style} />
              ))}
            </select>
          </label>
        )}
        {styles.length > 0 && (
          <ul className="tags" aria-label="Styles affichés">
            {styles.map((style) => (
              <li key={style}>
                <button
                  type="button"
                  className="secondary"
                  aria-label={`Retirer le style « ${styleName(style, sorting)} »`}
                  onClick={() => {
                    onChange(
                      'style',
                      styles.filter((other) => other !== style),
                    );
                  }}
                >
                  {styleName(style, sorting)} <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="segments" role="group" aria-label="Affichage">
          {[
            ['Graphe', ''],
            ['Liste', 'liste'],
          ].map(([label, value]) => (
            <button
              key={label}
              type="button"
              className="secondary"
              aria-pressed={asList === (value === 'liste')}
              onClick={() => {
                onChange('vue', value ? [value] : []);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p role="status" className="muted small">
        {count(shown.nodes.length, 'groupe')}, {count(shown.links.length, 'lien')}.
        {alone > 0 && ` ${count(alone, 'groupe est', 'groupes sont')} sans lien connu.`}
        {graph.pending > 0 &&
          ` Des liens peuvent manquer : ${count(graph.pending, 'groupe reste', 'groupes restent')} à lire.`}
      </p>
      {asList ? (
        <LinkList graph={shown} neighbours={neighbours} />
      ) : (
        <Suspense fallback={<div className="graph" />}>
          <Graph
            graph={shown}
            selected={selected}
            onSelect={(id) => {
              onChange('choix', id ? [id] : []);
            }}
          />
        </Suspense>
      )}
      {selection && <Details selection={selection} />}
      {!selection && !asList && (
        <p className="muted small">
          Touchez un groupe ou un lien pour voir les musiciens en commun.
        </p>
      )}
    </>
  );
}
