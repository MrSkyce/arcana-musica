import { type ReactNode, type SyntheticEvent, useState } from 'react';

import { useApi } from '../api/ApiContext';
import type { ApiClient } from '../api/client';
import { errorMessage } from '../api/client';
import { useKept } from '../ui/trail';
import type { Credit } from './api';

export interface Candidate {
  id: string;
  name: string;
  artists: Credit[];
  /** Tells apart those that have the same name. */
  details: string;
}

interface Props {
  /** One list is kept for each kind. */
  kind: string;
  heading: string;
  nothing: string;
  /** The fields of the search. */
  children: ReactNode;
  find: (api: ApiClient) => Promise<Candidate[]>;
  choose: (api: ApiClient, candidate: Candidate) => Promise<void>;
}

/** Searches the music source, for the user to choose from. */
export function Candidates({ kind, heading, nothing, children, find, choose }: Props) {
  const api = useApi();
  const [found, setFound] = useKept<Candidate[] | undefined>(`found-${kind}`, undefined);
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
      setFound(await find(api));
    });
  }

  return (
    <>
      <form onSubmit={search}>
        {children}
        <button type="submit" disabled={busy}>
          {busy ? 'Patientez…' : 'Rechercher'}
        </button>
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {found?.length === 0 && <p role="status">{nothing}</p>}
      {found && found.length > 0 && (
        <>
          <h2>{heading}</h2>
          <ul className="rows">
            {found.map((candidate) => {
              const { id, name, artists, details } = candidate;
              return (
                <li key={id}>
                  <div>
                    <strong>{name}</strong>
                    {artists.length > 0 && <span>{artists.map((by) => by.name).join(', ')}</span>}
                    {details && <span className="muted small">{details}</span>}
                  </div>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    aria-label={`Choisir « ${name} »${details && `, ${details}`}`}
                    onClick={() => {
                      void attempt(() => choose(api, candidate));
                    }}
                  >
                    Choisir
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
