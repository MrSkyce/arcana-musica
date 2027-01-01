import { Fragment, useCallback } from 'react';
import { Link } from 'react-router';

import { useApi } from '../api/ApiContext';
import { length, periodName, rolesName } from '../artists/labels';
import { useLoad } from '../ui/useLoad';
import { fetchLength, type Musician, pagePath, type TrackItem } from './api';

/** The albums of a track, and its length once the list of the tracks is read. */
export function TrackAlbums({ track }: { track: TrackItem }) {
  const api = useApi();
  const load = useCallback(() => fetchLength(api, track), [api, track]);
  // The page is complete without it: a failure is not worth a message.
  const { data: milliseconds } = useLoad(load, 'length');
  const { albums } = track;
  if (albums.length === 0) return null;
  return (
    <div>
      {albums.length > 1 ? 'Albums : ' : 'Album : '}
      {albums.map(({ id, name }, index) => (
        <Fragment key={id}>
          {index > 0 && ', '}
          <Link className="touch" to={pagePath('album', id)}>
            {name}
          </Link>
        </Fragment>
      ))}
      {milliseconds && <span className="muted"> · {length(milliseconds)}</span>}
    </div>
  );
}

export function Lineup({ lineup }: Pick<TrackItem, 'lineup'>) {
  if (!lineup) return null;
  return (
    <>
      <h2>Membres du groupe en {lineup.year}</h2>
      <ul className="links">
        {lineup.musicians.map((musician) => (
          <li key={musician.id}>
            <Link className="touch" to={pagePath('artist', musician.id)}>
              {musician.name}
            </Link>
            <span className="muted small">{part(musician)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

const part = ({ roles, doubt }: Musician) =>
  [rolesName(roles), doubt && periodName(doubt)].filter(Boolean).join(' · ');
