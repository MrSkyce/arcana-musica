import { Link } from 'react-router';

import { KeptDetails } from '../ui/KeptDetails';
import { isRealName, type Relation } from './api';
import { partName } from './labels';

function Member({ member }: { member: Relation }) {
  const details = partName(member);
  return (
    <KeptDetails
      name={member.id}
      summary={
        <span>
          <strong>{member.name}</strong>
          {details && <span className="muted small">{details}</span>}
        </span>
      }
    >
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
      {member.otherNames.length > 0 && (
        <p>
          {member.otherNames.length > 1 ? 'Autres noms : ' : 'Autre nom : '}
          {member.otherNames.map(({ name }) => name).join(', ')}
        </p>
      )}
    </KeptDetails>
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
            <span className="muted small">{partName(relation)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Relations({ relations }: { relations: Relation[] }) {
  const members = relations.filter(({ kind, outgoing }) => kind === 'member' && !outgoing);
  const bands = relations.filter(({ kind, outgoing }) => kind === 'member' && outgoing);
  const projects = relations.filter(
    (relation) => relation.kind !== 'member' && !isRealName(relation),
  );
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
      <Links title="Projets liés" relations={projects} />
    </>
  );
}
