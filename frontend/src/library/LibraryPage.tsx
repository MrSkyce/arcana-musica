import { useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';

import { useApi } from '../api/ApiContext';
import { count } from '../ui/format';
import { LoadError } from '../ui/LoadError';
import { useKept } from '../ui/trail';
import { useLoad } from '../ui/useLoad';
import { fetchLibrary, type Item, pagePath, statusOf } from './api';
import { distinct, filterItems, type Filters } from './filter';
import { formatMark, KIND_NAMES, KINDS, MEDIA, STATUSES, statusName } from './labels';

const PAGE_SIZE = 50;

export function LibraryPage() {
  const api = useApi();
  const { data: items, error, reload } = useLoad(useCallback(() => fetchLibrary(api), [api]));
  return (
    <section>
      <h1>Bibliothèque</h1>
      <p>
        <Link to="/bibliotheque/ajout">Ajouter un groupe ou un album</Link>
      </p>
      {error && <LoadError message={error} onRetry={reload} />}
      {items ? <Shelf items={items} /> : !error && <p className="muted">Chargement…</p>}
    </section>
  );
}

function Shelf({ items }: { items: Item[] }) {
  // In the address, so that going back finds the same list.
  const [query, setQuery] = useSearchParams();
  const [limit, setLimit] = useKept('limit', PAGE_SIZE);
  const read = (name: string) => query.get(name) ?? '';
  const filters = {
    words: read('q'),
    kind: read('type'),
    status: read('statut'),
    tag: read('tag'),
    genre: read('style'),
    owned: read('support'),
  } as Filters;
  const tags = useMemo(() => distinct(items.flatMap((item) => item.tags)), [items]);
  const genres = useMemo(() => distinct(items.flatMap((item) => item.genres)), [items]);
  const found = filterItems(items, filters);
  const filtered = Object.values(filters).some(Boolean);

  function set(name: string, value: string) {
    setLimit(PAGE_SIZE);
    setQuery(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );
  }

  const select = (label: string, name: string, all: string, options: [string, string][]) => (
    <label>
      {label}
      <select
        value={read(name)}
        onChange={({ target }) => {
          set(name, target.value);
        }}
      >
        <option value="">{all}</option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
  const same = (values: string[]) => values.map((value): [string, string] => [value, value]);

  if (items.length === 0) {
    return <p className="muted">Votre bibliothèque se remplit avec les écoutes reconnues.</p>;
  }
  return (
    <>
      <div role="search" className="filters">
        <label>
          Rechercher
          <input
            type="search"
            value={filters.words}
            onChange={({ target }) => {
              set('q', target.value);
            }}
          />
        </label>
        <div className="fields">
          {select('Type', 'type', 'Tous', KINDS)}
          {select('Statut', 'statut', 'Tous', STATUSES)}
          {select('Tag', 'tag', 'Tous', same(tags))}
          {select('Style', 'style', 'Tous', same(genres))}
          {select('Possession', 'support', 'Toutes', [['any', 'Possédé'], ...MEDIA])}
        </div>
      </div>
      <p role="status" className="muted">
        {found.length > 0 ? count(found.length, 'résultat') : 'Aucun élément ne correspond.'}
      </p>
      {filtered && (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setQuery({}, { replace: true });
          }}
        >
          Effacer les filtres
        </button>
      )}
      <ul className="rows">
        {found.slice(0, limit).map((item) => (
          <Row key={`${item.kind}-${item.id}`} item={item} />
        ))}
      </ul>
      {found.length > limit && (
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
    </>
  );
}

function Row({ item }: { item: Item }) {
  const media = MEDIA.filter(([medium]) => item.media.includes(medium)).map(([, label]) => label);
  const facts = [
    KIND_NAMES[item.kind],
    statusName(statusOf(item)),
    item.rating !== null && `${formatMark(item.rating)} sur 5`,
    media.length > 0 && `Possédé (${media.join(', ')})`,
    ...item.tags,
  ];
  return (
    <li>
      <div>
        <Link className="touch" to={pagePath(item.kind, item.id)}>
          {item.name}
        </Link>
        {item.artists.length > 0 && <span>{item.artists.map(({ name }) => name).join(', ')}</span>}
        <span className="muted small">{facts.filter(Boolean).join(' · ')}</span>
      </div>
    </li>
  );
}
