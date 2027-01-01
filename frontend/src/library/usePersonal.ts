import { useState } from 'react';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { type Changes, type Named, type Personal, saveChanges } from './api';

/** Shows a change at once, and takes it back when it could not be saved. */
export function usePersonal(initial: Personal, named: Named, onSaved?: () => void) {
  const api = useApi();
  // Until the user changes something here, what the server says wins.
  const [own, setOwn] = useState<Personal>();
  const personal = own ?? initial;
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function change(changes: Changes) {
    const before = personal;
    setBusy(true);
    setError(undefined);
    setOwn({ ...before, ...changes });
    try {
      const saved = await saveChanges(api, before, named, changes);
      setOwn({ ...before, ...saved });
      onSaved?.();
    } catch (cause) {
      setOwn(before);
      setError(`Modification non enregistrée. ${errorMessage(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  // They may have changed since, and do not depend on what is typed here.
  const { listenCount, albumListened } = initial;
  return { personal: { ...personal, listenCount, albumListened }, error, busy, change };
}

export type Editing = ReturnType<typeof usePersonal>;
