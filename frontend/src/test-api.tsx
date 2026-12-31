import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';

import { ApiContext } from './api/ApiContext';

export function fakeApi() {
  return {
    get: vi.fn<(path: string) => Promise<unknown>>(),
    post: vi.fn<(path: string, body?: unknown) => Promise<unknown>>(),
    put: vi.fn<(path: string, body: unknown) => Promise<unknown>>(),
  };
}

export function renderWithApi(page: ReactElement, api: ReturnType<typeof fakeApi>, at = '/') {
  return render(
    <ApiContext value={api}>
      <MemoryRouter initialEntries={[at]}>{page}</MemoryRouter>
    </ApiContext>,
  );
}
