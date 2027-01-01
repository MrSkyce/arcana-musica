import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';

import { ApiContext } from './api/ApiContext';
import { TrailProvider } from './ui/TrailProvider';

export function fakeApi() {
  return {
    get: vi.fn<(path: string) => Promise<unknown>>(),
    post: vi.fn<(path: string, body?: unknown) => Promise<unknown>>(),
    put: vi.fn<(path: string, body: unknown) => Promise<unknown>>(),
    patch: vi.fn<(path: string, body: unknown) => Promise<unknown>>(),
    delete: vi.fn<(path: string) => Promise<unknown>>(),
  };
}

export function renderWithApi(page: ReactElement, api: ReturnType<typeof fakeApi>, at = '/') {
  return render(
    <ApiContext value={api}>
      <MemoryRouter initialEntries={[at]}>
        <TrailProvider>{page}</TrailProvider>
      </MemoryRouter>
    </ApiContext>,
  );
}

/** The button of a filter: it also tells the current choice. */
export const filter = (label: string) =>
  screen.getByRole('button', {
    name: (name) => name === label || name.startsWith(`${label} : `),
  });

export async function choose(label: string, choice: string) {
  await userEvent.click(filter(label));
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: choice }));
}
