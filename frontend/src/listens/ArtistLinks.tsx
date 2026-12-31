import { Fragment } from 'react';
import { Link } from 'react-router';

import type { Credit } from './api';

export function ArtistLinks({ artists }: { artists: Credit[] }) {
  return (
    <span>
      {artists.map(({ id, name }, index) => (
        <Fragment key={id}>
          {index > 0 && ', '}
          <Link className="touch" to={`/groupes/${id}`}>
            {name}
          </Link>
        </Fragment>
      ))}
    </span>
  );
}
