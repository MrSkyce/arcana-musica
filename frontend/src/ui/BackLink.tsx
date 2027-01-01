import type { MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router';

import { describeStep, usePreviousStep } from './trail';

/** Goes back as the button of the phone does, or to `section` when nothing comes before. */
export function BackLink({ section }: { section: '/ecoutes' | '/bibliotheque' }) {
  const navigate = useNavigate();
  const previous = usePreviousStep();
  const target = previous ?? { path: section, kept: new Map<string, unknown>() };

  function goBack(event: MouseEvent) {
    const elsewhere = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
    if (!previous || elsewhere) return;
    event.preventDefault();
    void navigate(-1);
  }

  return (
    <p>
      <Link className="touch" to={target.path} onClick={goBack}>
        Retour {describeStep(target)}
      </Link>
    </p>
  );
}
