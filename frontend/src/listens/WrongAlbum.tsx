import { Link } from 'react-router';

import { albumCorrectionPath } from './api';

/** Leads to the choice of another album for the same listens. */
export function WrongAlbum({ id }: { id: string }) {
  return (
    <p>
      <Link className="touch" to={albumCorrectionPath(id)}>
        Ce n’est pas le bon album ?
      </Link>
    </p>
  );
}
