import { useEffect } from 'react';

let tasks = 0;

/** What a reload would lose: a request that writes, or a choice that is not saved yet. */
export const isBusy = () => tasks > 0;

export async function whileBusy<T>(work: Promise<T>): Promise<T> {
  tasks++;
  try {
    return await work;
  } finally {
    tasks--;
  }
}

/** Tells that the screen holds something that the user did not save. */
export function useUnsaved(unsaved = true) {
  useEffect(() => {
    if (!unsaved) return;
    tasks++;
    return () => {
      tasks--;
    };
  }, [unsaved]);
}
