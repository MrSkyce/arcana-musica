import { type SyntheticEvent, useCallback, useMemo, useState } from 'react';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { fetchLibrary } from '../library/api';
import { BackLink } from '../ui/BackLink';
import { count } from '../ui/format';
import { KeptDetails } from '../ui/KeptDetails';
import { LoadError } from '../ui/LoadError';
import { searchFor } from '../ui/search';
import { useKept } from '../ui/trail';
import { useUnsaved } from '../update/busy';
import { useLoad } from '../ui/useLoad';
import { fetchSorting, moveGenre, type Sorting } from './api';
import { countGenres, genreShelves, type Style } from './families';

/** Where the genres of the library belong. The user has the last word. */
export function GenresPage() {
  const api = useApi();
  const load = useCallback(async () => {
    const [items, sorting] = await Promise.all([fetchLibrary(api), fetchSorting(api)]);
    return { bands: items.filter(({ kind }) => kind === 'artist'), sorting };
  }, [api]);
  const { data, error, reload, show } = useLoad(load);
  const [words, setWords] = useKept('words', '');
  const [moved, setMoved] = useState<string>();

  const genres = useMemo(() => countGenres(data?.bands ?? []), [data]);
  const isNamed = searchFor(words);
  const found = genres.filter(({ name }) => isNamed(name));

  const rows = (shown: Style[], { bands, sorting }: NonNullable<typeof data>) => (
    <ul className="rows genres">
      {shown.map((genre) => (
        <Row
          key={genre.name}
          genre={genre}
          sorting={sorting}
          onMoved={(sorting) => {
            show({ bands, sorting });
            setMoved(genre.name);
          }}
        />
      ))}
    </ul>
  );

  return (
    <section>
      <BackLink section="/bibliotheque" />
      <h1>Ranger les genres</h1>
      <p className="muted">
        Les filtres par style suivent ce rangement. Un genre peut appartenir à plusieurs familles.
      </p>
      {!data && !error && <p className="muted">Chargement…</p>}
      {error && <LoadError message={error} onRetry={reload} />}
      {data && genres.length === 0 && (
        <p>Les genres apparaîtront ici avec les groupes de votre bibliothèque.</p>
      )}
      {data && genres.length > 0 && (
        <>
          <div role="search" className="filters">
            <label>
              Rechercher un genre
              <input
                type="search"
                value={words}
                onChange={({ target }) => {
                  setWords(target.value);
                }}
              />
            </label>
          </div>
          <p role="status" className="muted">
            {moved
              ? `« ${moved} » : ${familyNames(moved, data.sorting)}`
              : words && (found.length > 0 ? count(found.length, 'genre') : 'Aucun genre trouvé.')}
          </p>
          {words
            ? rows(found, data)
            : genreShelves(data.bands, data.sorting).map(({ value, name, bands, genres }) => (
                <KeptDetails
                  key={value}
                  name={value}
                  summary={
                    <span>
                      <strong>{name}</strong>
                      <span className="muted small">
                        {count(genres.length, 'genre')} · {count(bands, 'groupe')}
                      </span>
                    </span>
                  }
                >
                  {rows(genres, data)}
                </KeptDetails>
              ))}
        </>
      )}
    </section>
  );
}

/** A subfamily says enough: its family is not repeated. */
function familyNames(genre: string, { families, genres }: Sorting): string {
  const own = families.filter(({ id }) => genres[genre]?.includes(id));
  const divided = new Set(own.map(({ parent }) => parent));
  return own
    .filter(({ id }) => !divided.has(id))
    .map(({ name }) => name)
    .join(' · ');
}

interface RowProps {
  genre: Style;
  sorting: Sorting;
  onMoved: (sorting: Sorting) => void;
}

function Row({ genre: { name, bands }, sorting, onMoved }: RowProps) {
  const [open, setOpen] = useState(false);
  const isChanged = sorting.changed.includes(name);
  return (
    <li>
      <div>
        <strong>{name}</strong>
        <span>{familyNames(name, sorting)}</span>
        <span className="muted small">
          {count(bands, 'groupe')}
          {isChanged && ' · Modifié'}
        </span>
      </div>
      <button
        type="button"
        className="secondary"
        aria-expanded={open}
        aria-label={`Ranger « ${name} »`}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {open ? 'Fermer' : 'Ranger'}
      </button>
      {open && (
        <Families
          genre={name}
          sorting={sorting}
          isChanged={isChanged}
          onMoved={(sorting) => {
            setOpen(false);
            onMoved(sorting);
          }}
        />
      )}
    </li>
  );
}

interface FamiliesProps {
  genre: string;
  sorting: Sorting;
  isChanged: boolean;
  onMoved: (sorting: Sorting) => void;
}

function Families({ genre, sorting, isChanged, onMoved }: FamiliesProps) {
  const api = useApi();
  const { families } = sorting;
  // This form only shows while the user sorts a genre.
  useUnsaved();
  const [chosen, setChosen] = useState(() => sorting.genres[genre] ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function save(wanted: string[] | null) {
    setBusy(true);
    setError(undefined);
    try {
      onMoved(await moveGenre(api, genre, wanted));
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    if (chosen.length === 0) setError('Choisissez au moins une famille.');
    else void save(chosen);
  }

  function toggle(id: string, parent: string | null, checked: boolean) {
    setError(undefined);
    setChosen(
      checked
        ? [...new Set([...chosen, id, ...(parent ? [parent] : [])])]
        : // Without the family, its subfamilies mean nothing.
          chosen.filter(
            (other) => other !== id && !families.some((f) => f.id === other && f.parent === id),
          ),
    );
  }

  const boxes = (parent: string | null) =>
    families
      .filter((family) => family.parent === parent)
      .map(({ id, name }) => (
        <label key={id} className="choice">
          <input
            type="checkbox"
            checked={chosen.includes(id)}
            disabled={busy}
            onChange={({ target }) => {
              toggle(id, parent, target.checked);
            }}
          />
          {name}
        </label>
      ));

  return (
    <form className="panel" aria-label={`Familles de « ${genre} »`} onSubmit={submit}>
      {families
        .filter(({ id }) => families.some(({ parent }) => parent === id))
        .map(({ id, name }) => (
          <fieldset key={id}>
            <legend>Sous-familles du {name.toLowerCase()}</legend>
            {boxes(id)}
          </fieldset>
        ))}
      <fieldset>
        <legend>Familles</legend>
        {boxes(null)}
      </fieldset>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="submit" disabled={busy}>
          Enregistrer
        </button>
        {isChanged && (
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => {
              void save(null);
            }}
          >
            Rétablir l’origine
          </button>
        )}
      </div>
    </form>
  );
}
