import { type SyntheticEvent, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { BackLink } from '../ui/BackLink';
import { useKept } from '../ui/trail';
import { fetchSuggestions, saveCorrection, type Suggestion } from './api';
import { ArtistLinks } from './ArtistLinks';

export function CorrectionPage() {
  const [query] = useSearchParams();
  const [artist, title] = [query.get('artiste') ?? '', query.get('titre') ?? ''];
  return <Correction key={`${artist}|${title}`} artist={artist} title={title} />;
}

function Correction({ artist, title }: { artist: string; title: string }) {
  const api = useApi();
  const [searched, setSearched] = useKept('searched', { artist, title });
  const [suggestions, setSuggestions] = useKept<Suggestion[] | undefined>('suggestions', undefined);
  const [chosen, setChosen] = useKept<Suggestion | undefined>('chosen', undefined);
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

  function search(event: SyntheticEvent) {
    event.preventDefault();
    void attempt(async () => {
      setSuggestions(await fetchSuggestions(api, searched.artist, searched.title));
    });
  }

  function choose(suggestion: Suggestion) {
    void attempt(async () => {
      await saveCorrection(api, artist, title, suggestion.id);
      setChosen(suggestion);
    });
  }

  const alert = error && (
    <p role="alert" className="error">
      {error}
    </p>
  );
  const back = <BackLink section="/ecoutes" />;

  if (chosen) {
    return (
      <section>
        {back}
        <h1>Correction enregistrée</h1>
        <p role="status">
          Toutes les écoutes de « {title} » sont rattachées à « {chosen.title} », de{' '}
          <ArtistLinks artists={chosen.artists} />.
        </p>
      </section>
    );
  }

  return (
    <section>
      {back}
      <h1>Corriger une écoute</h1>
      <p>
        <strong>{title}</strong>
        <br />
        {artist}
      </p>
      <form onSubmit={search}>
        <label>
          Artiste
          <input
            required
            maxLength={500}
            value={searched.artist}
            onChange={(event) => {
              setSearched({ ...searched, artist: event.target.value });
            }}
          />
        </label>
        <label>
          Titre
          <input
            required
            maxLength={500}
            value={searched.title}
            onChange={(event) => {
              setSearched({ ...searched, title: event.target.value });
            }}
          />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? 'Patientez…' : 'Rechercher'}
        </button>
      </form>
      {alert}
      {suggestions?.length === 0 && (
        <p role="status">Aucun morceau trouvé. Essayez une autre orthographe.</p>
      )}
      {suggestions && suggestions.length > 0 && (
        <>
          <h2>Morceaux trouvés</h2>
          <ul className="rows">
            {suggestions.map((suggestion) => (
              <li key={suggestion.id}>
                <div>
                  <strong>{suggestion.title}</strong>
                  <span>{suggestion.artists.map(({ name }) => name).join(', ')}</span>
                  {suggestion.album && <span className="muted small">{suggestion.album}</span>}
                </div>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  aria-label={`Choisir « ${suggestion.title} », ${suggestion.album ?? 'sans album'}`}
                  onClick={() => {
                    choose(suggestion);
                  }}
                >
                  Choisir
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
