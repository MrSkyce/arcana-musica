import './styles.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import { createAuth, createDevAuth, loadConfig } from './auth/auth';
import { StartupError } from './pages/StartupError';
import { keepUpToDate } from './update/update';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');
const root = createRoot(container);

// First: a version that fails to start must still be replaced by the next one.
if (import.meta.env.PROD) keepUpToDate();

try {
  const auth = import.meta.env.DEV ? createDevAuth() : createAuth(await loadConfig());
  root.render(
    <StrictMode>
      <App auth={auth} />
    </StrictMode>,
  );
} catch {
  root.render(<StartupError />);
}
