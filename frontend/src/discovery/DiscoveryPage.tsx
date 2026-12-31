import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';

import { useApi } from '../api/ApiContext';
import { formatMoment } from '../ui/format';
import { LoadError } from '../ui/LoadError';
import { useLoad } from '../ui/useLoad';
import { type Discovery, fetchDiscovery } from './api';
import { Proposals } from './Proposals';
import { Releases } from './Releases';

export function DiscoveryPage() {
  const api = useApi();
  const load = useCallback(() => fetchDiscovery(api), [api]);
  const { data, error, reload } = useLoad(load);

  return (
    <section>
      <h1>Découverte</h1>
      {data?.empty === false && <Lists discovery={data} />}
      {data?.empty && (
        <>
          <p>Les groupes proches et les nouvelles sorties viendront avec vos premières écoutes.</p>
          <p>
            <Link to="/bibliotheque/ajout">Ajouter un groupe</Link>
          </p>
        </>
      )}
      {error && <LoadError message={error} onRetry={reload} />}
      {!error && !data && (
        <p role="status" className="muted">
          Chargement…
        </p>
      )}
    </section>
  );
}

function Lists({ discovery }: { discovery: Discovery }) {
  // In the address, so that going back finds the same list.
  const [query, setQuery] = useSearchParams();
  const onReleases = query.get('vue') === 'sorties';
  return (
    <>
      <div className="segments" role="group" aria-label="Affichage">
        {[
          { label: 'Groupes', releases: false },
          { label: 'Sorties', releases: true },
        ].map(({ label, releases }) => (
          <button
            key={label}
            type="button"
            className="secondary"
            aria-pressed={onReleases === releases}
            onClick={() => {
              setQuery(releases ? { vue: 'sorties' } : {}, { replace: true });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {onReleases ? (
        <Releases releases={discovery.releases} />
      ) : (
        <Proposals proposals={discovery.artists} />
      )}
      <p className="muted small">
        {discovery.updatedAt === null
          ? 'La première recherche se fera dans l’heure qui vient.'
          : `Dernière recherche : ${formatMoment(discovery.updatedAt)}.`}
      </p>
    </>
  );
}
