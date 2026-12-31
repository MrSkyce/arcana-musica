import { Link } from 'react-router';

import type { Relation } from './api';
import { periodName, roleName } from './labels';

function describe({ roles, periods }: Relation): string {
  return [roles.map(roleName).join(', '), periods.map(periodName).filter(Boolean).join(', ')]
    .filter(Boolean)
    .join(' · ');
}

function Member({ member }: { member: Relation }) {
  const details = describe(member);
  return (
    <details>
      <summary>
        <span>
          <strong>{member.name}</strong>
          {details && <span className="muted small">{details}</span>}
        </span>
      </summary>
      <ul className="links">
        {member.otherBands.map(({ id, name }) => (
          <li key={id}>
            <Link className="touch" to={`/groupes/${id}`}>
              {name}
            </Link>
          </li>
        ))}
      </ul>
      {member.otherBands.length === 0 && <p className="muted">Aucun autre groupe connu.</p>}
    </details>
  );
}

function Members({ title, members }: { title: string; members: Relation[] }) {
  if (members.length === 0) return null;
  return (
    <>
      <h3>{title}</h3>
      {members.map((member) => (
        <Member key={member.id} member={member} />
      ))}
    </>
  );
}

function Links({ title, relations }: { title: string; relations: Relation[] }) {
  if (relations.length === 0) return null;
  return (
    <>
      <h2>{title}</h2>
      <ul className="links">
        {relations.map((relation) => (
          <li key={`${relation.kind}-${relation.id}`}>
            <Link className="touch" to={`/groupes/${relation.id}`}>
              {relation.name}
            </Link>
            <span className="muted small">{describe(relation)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Relations({ relations }: { relations: Relation[] }) {
  const members = relations.filter(({ kind, outgoing }) => kind === 'member' && !outgoing);
  const bands = relations.filter(({ kind, outgoing }) => kind === 'member' && outgoing);
  const others = relations.filter(({ kind }) => kind !== 'member');
  return (
    <>
      {members.length > 0 && (
        <>
          <h2>Membres</h2>
          <Members title="Actuels" members={members.filter(({ current }) => current)} />
          <Members title="Anciens" members={members.filter(({ current }) => !current)} />
        </>
      )}
      <Links title="Groupes" relations={bands} />
      <Links title="Autres noms et projets liés" relations={others} />
    </>
  );
}
