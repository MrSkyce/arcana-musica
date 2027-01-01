import { type SyntheticEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { ALBUM_KINDS, countryName } from '../artists/labels';
import { BackLink } from '../ui/BackLink';
import { useKept } from '../ui/trail';
import { attachAlbum, createAlbum, pagePath, type Result, saveChanges, search } from './api';

/** Adds a band or an album, or links an album typed by hand to a known one. */
export function AddPage() {
  const [query] = useSearchParams();
  const attached = query.get('rattacher');
  return <Add key={attached} attached={attached} words={query.get('q') ?? ''} />;
}

function Add({ attached, words: initial }: { attached: string | null; words: string }) {
  const api = useApi();
  const navigate = useNavigate();
  const [kind, setKind] = useKept<Result['kind']>('kind', attached ? 'album' : 'artist');
  const [words, setWords] = useKept('words', initial);
  const [results, setResults] = useKept<Result[] | undefined>('results', undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function attempt(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function find(event: SyntheticEvent) {
    event.preventDefault();
    void attempt(async () => {
      setResults(await search(api, kind, words));
    });
  }

  function choose(result: Result) {
    void attempt(async () => {
      if (attached) await attachAlbum(api, attached, result);
      else await saveChanges(api, result, result, { added: true });
      await navigate(pagePath(result.kind, result.id), { replace: true });
    });
  }

  function create(artist: string, title: string) {
    void attempt(async () => {
      const id = await createAlbum(api, artist, title);
      await navigate(pagePath('album', id), { replace: true });
    });
  }

  const kinds: [Result['kind'], string][] = [
    ['artist', 'Un groupe ou un artiste'],
    ['album', 'Un album'],
  ];
  return (
    <section>
      <BackLink section="/bibliotheque" />
      <h1>{attached ? 'Rattacher un album' : 'Ajouter à la bibliothèque'}</h1>
      {attached && <p>La note, les tags, les supports et les écoutes seront conservés.</p>}
      <form onSubmit={find}>
        {!attached && (
          <fieldset>
            <legend>Que cherchez-vous ?</legend>
            {kinds.map(([value, label]) => (
              <label key={value} className="choice">
                <input
                  type="radio"
                  name="kind"
                  checked={kind === value}
                  onChange={() => {
                    setKind(value);
                    setResults(undefined);
                  }}
                />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        <label>
          {kind === 'artist' ? 'Nom' : 'Titre, artiste'}
          <input
            type="search"
            required
            maxLength={200}
            value={words}
            onChange={({ target }) => {
              setWords(target.value);
            }}
          />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? 'Patientez…' : 'Rechercher'}
        </button>
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {results?.length === 0 && <p role="status">Aucun résultat. Essayez avec moins de mots.</p>}
      <ul className="rows">
        {results?.map((result) => (
          <li key={result.id}>
            <div>
              <strong>{result.name}</strong>
              {result.artists.length > 0 && (
                <span>{result.artists.map(({ name }) => name).join(', ')}</span>
              )}
              <span className="muted small">{describe(result)}</span>
            </div>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              aria-label={`${attached ? 'Choisir' : 'Ajouter'} « ${result.name} »`}
              onClick={() => {
                choose(result);
              }}
            >
              {attached ? 'Choisir' : 'Ajouter'}
            </button>
          </li>
        ))}
      </ul>
      {!attached && kind === 'album' && results && <TypedAlbum busy={busy} onCreate={create} />}
    </section>
  );
}

function describe({ country, details, albumKind, released }: Result): string {
  const kind = ALBUM_KINDS.find(([value]) => value === albumKind)?.[2];
  return [country && countryName(country), details, kind, released?.slice(0, 4)]
    .filter(Boolean)
    .join(' · ');
}

interface TypedAlbumProps {
  busy: boolean;
  onCreate: (artist: string, title: string) => void;
}

function TypedAlbum({ busy, onCreate }: TypedAlbumProps) {
  const [artist, setArtist] = useState('');
  const [title, setTitle] = useState('');
  return (
    <details>
      <summary>L’album n’est pas dans la liste</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onCreate(artist, title);
        }}
      >
        <label>
          Artiste
          <input
            required
            maxLength={500}
            value={artist}
            onChange={({ target }) => {
              setArtist(target.value);
            }}
          />
        </label>
        <label>
          Titre de l’album
          <input
            required
            maxLength={500}
            value={title}
            onChange={({ target }) => {
              setTitle(target.value);
            }}
          />
        </label>
        <button type="submit" disabled={busy}>
          Créer l’album
        </button>
      </form>
    </details>
  );
}
