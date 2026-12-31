import { type SyntheticEvent, useId, useState } from 'react';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { addListen, fetchTags, type Medium, type Status, statusOf } from './api';
import { formatMark, MEDIA, STATUSES, statusName } from './labels';
import type { Editing } from './usePersonal';

const RATINGS = Array.from({ length: 10 }, (_, index) => 5 - index / 2);

interface Props {
  editing: Editing;
  onListened?: () => void;
}

/** Rating, status and tags, with the media and the listens of an album. */
export function Editor({ editing, onListened }: Props) {
  const { personal, error, busy, change } = editing;
  const automatic = statusName(statusOf({ ...personal, status: null })) ?? '';
  return (
    <div className="panel editor">
      <div className="fields">
        <label>
          Note
          <select
            value={personal.rating ?? ''}
            disabled={busy}
            onChange={({ target }) => {
              void change({
                rating: target.value ? Number(target.value) : null,
              });
            }}
          >
            <option value="">Non noté</option>
            {RATINGS.map((rating) => (
              <option key={rating} value={rating}>
                {formatMark(rating)} sur 5
              </option>
            ))}
          </select>
        </label>
        <label>
          Statut
          <select
            value={personal.status ?? ''}
            disabled={busy}
            onChange={({ target }) => {
              void change({ status: (target.value || null) as Status | null });
            }}
          >
            <option value="">{automatic} (auto)</option>
            {STATUSES.map(([status, label]) => (
              <option key={status} value={status}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Tags editing={editing} />
      {personal.kind === 'album' && <Media editing={editing} onListened={onListened} />}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}

function Tags({ editing: { personal, busy, change } }: { editing: Editing }) {
  const api = useApi();
  const list = useId();
  const [tag, setTag] = useState('');
  const [known, setKnown] = useState<string[]>();

  function suggest() {
    if (known) return;
    setKnown([]);
    // Only a help: typing works without it.
    fetchTags(api).then(setKnown, () => {
      setKnown(undefined);
    });
  }

  function add(event: SyntheticEvent) {
    event.preventDefault();
    if (!tag.trim()) return;
    void change({ tags: [...personal.tags, tag] });
    setTag('');
  }

  return (
    <>
      {personal.tags.length > 0 && (
        <ul className="tags" aria-label="Tags">
          {personal.tags.map((shown) => (
            <li key={shown}>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                aria-label={`Retirer le tag « ${shown} »`}
                onClick={() => {
                  void change({
                    tags: personal.tags.filter((other) => other !== shown),
                  });
                }}
              >
                {shown} <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="inline" onSubmit={add}>
        <label>
          Nouveau tag
          <input
            list={list}
            maxLength={50}
            value={tag}
            onFocus={suggest}
            onChange={({ target }) => {
              setTag(target.value);
            }}
          />
        </label>
        <datalist id={list}>
          {known?.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <button type="submit" className="secondary" disabled={busy}>
          Ajouter
        </button>
      </form>
    </>
  );
}

function Media({ editing, onListened }: Props) {
  const { personal, busy, change } = editing;
  const { media } = personal;
  return (
    <>
      <fieldset>
        <legend>Je le possède en</legend>
        {MEDIA.map(([medium, label]) => (
          <label key={medium} className="choice">
            <input
              type="checkbox"
              checked={media.includes(medium)}
              disabled={busy}
              onChange={({ target }) => {
                const others = media.filter((other) => other !== medium);
                void change({
                  media: target.checked ? [...others, medium] : others,
                });
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      {media.length > 0 && <Listening id={personal.id} media={media} onListened={onListened} />}
    </>
  );
}

interface ListeningProps {
  id: string;
  media: Medium[];
  onListened?: () => void;
}

function Listening({ id, media, onListened }: ListeningProps) {
  const api = useApi();
  const [date, setDate] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'saved'>('idle');
  const [error, setError] = useState<string>();

  async function listen(medium: Medium) {
    setState('sending');
    setError(undefined);
    try {
      await addListen(api, id, medium, date ? new Date(date).getTime() / 1000 : undefined);
      setState('saved');
      setDate('');
      onListened?.();
    } catch (cause) {
      setState('idle');
      setError(`Écoute non enregistrée. ${errorMessage(cause)}`);
    }
  }

  return (
    <>
      <label>
        Date de l’écoute (maintenant si vide)
        <input
          type="datetime-local"
          value={date}
          onChange={({ target }) => {
            setDate(target.value);
          }}
        />
      </label>
      <div className="actions">
        {MEDIA.filter(([medium]) => media.includes(medium)).map(([medium, label]) => (
          <button
            key={medium}
            type="button"
            disabled={state === 'sending'}
            onClick={() => void listen(medium)}
          >
            Je l’écoute{media.length > 1 && ` (${label})`}
          </button>
        ))}
      </div>
      {state === 'saved' && <p role="status">Écoute ajoutée à l’historique.</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  );
}
