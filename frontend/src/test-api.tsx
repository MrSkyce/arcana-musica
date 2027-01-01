import { render } from '@testing-library/react';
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
