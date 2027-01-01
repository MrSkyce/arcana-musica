import { useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';

import { useApi } from '../api/ApiContext';
import { fetchSorting, type Sorting } from '../genres/api';
import { genresOf, isFamily, isStyle, styleChoices, styleGroups } from '../genres/families';
import { count } from '../ui/format';
import { LoadError } from '../ui/LoadError';
import { type ChoiceGroup, Picker } from '../ui/Picker';
import { useKept } from '../ui/trail';
import { useLoad } from '../ui/useLoad';
import { fetchLibrary, type Item, pagePath, statusOf } from './api';
import { distinct, filterItems, type Filters } from './filter';
import { formatMark, KIND_NAMES, KINDS, MEDIA, STATUSES, statusName } from './labels';

const PAGE_SIZE = 50;

export function LibraryPage() {
  const api = useApi();
  const load = useCallback(async () => {
    const [items, sorting] = await Promise.all([fetchLibrary(api), fetchSorting(api)]);
    return { items, sorting };
  }, [api]);
  const { data, error, reload } = useLoad(load);
  return (
    <section>
      <h1>Bibliothèque</h1>
      <p>
        <Link to="/bibliotheque/ajout">Ajouter un groupe ou un album</Link>
      </p>
      {error && <LoadError message={error} onRetry={reload} />}
      {data ? <Shelf {...data} /> : !error && <p className="muted">Chargement…</p>}
    </section>
  );
}

function Shelf({ items, sorting }: { items: Item[]; sorting: Sorting }) {
  // In the address, so that going back finds the same list.
  const [query, setQuery] = useSearchParams();
  const [limit, setLimit] = useKept('limit', PAGE_SIZE);
  const read = (name: string) => query.get(name) ?? '';
  // An old address may name a style that no longer exists.
  const family = isFamily(read('style'), sorting) ? read('style') : '';
  const genre = family && isStyle(read('genre'), sorting) ? read('genre') : '';
  const filters = {
    words: read('q'),
    kind: read('type'),
    status: read('statut'),
    tag: read('tag'),
    style: genre || family,
    owned: read('support'),
  } as Filters;
  const tags = useMemo(() => distinct(items.flatMap((item) => item.tags)), [items]);
  const bands = useMemo(() => items.filter(({ kind }) => kind === 'artist'), [items]);
  const groups = useMemo(() => styleGroups(bands, sorting), [bands, sorting]);
  const genres = family ? genresOf(family, bands, sorting) : [];
  const found = filterItems(items, filters, sorting);
  const filtered = Object.values(filters).some(Boolean);

  function set(name: string, value: string) {
    setLimit(PAGE_SIZE);
    setQuery(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        // The genre belongs to the former family.
        if (name === 'style') next.delete('genre');
        return next;
      },
      { replace: true },
    );
  }

  const pick = (
    label: string,
    name: string,
    all: string,
    groups: ChoiceGroup[],
    value = read(name),
    search?: string,
  ) => (
    <Picker
      label={label}
      all={all}
      groups={groups}
      chosen={value ? [value] : []}
      search={search}
      onChoose={(choice) => {
        set(name, choice);
      }}
    />
  );
  const named = (options: [string, string][]) => [
    { choices: options.map(([value, name]) => ({ value, name })) },
  ];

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
        <div className="pickers">
          {pick('Type', 'type', 'Tous', named(KINDS))}
          {pick('Statut', 'statut', 'Tous', named(STATUSES))}
          {pick(
            'Tag',
            'tag',
            'Tous',
            named(tags.map((tag) => [tag, tag])),
            read('tag'),
            'Rechercher un tag',
          )}
          {pick('Possession', 'support', 'Toutes', named([['any', 'Possédé'], ...MEDIA]))}
          {pick('Style', 'style', 'Tous', styleChoices(groups), family)}
          {family &&
            pick('Genre', 'genre', 'Tous', [{ choices: genres }], genre, 'Rechercher un genre')}
        </div>
      </div>
      <div className="found">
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
      </div>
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
