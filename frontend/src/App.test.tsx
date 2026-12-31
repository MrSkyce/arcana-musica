import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { App } from './App';

test('displays the application name', () => {
  render(<App />);

  expect(screen.getByRole('heading', { name: 'Arcana Musica' })).toBeInTheDocument();
});
