import './styles.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import { createAuth, createDevAuth, loadConfig } from './auth/auth';
import { StartupError } from './pages/StartupError';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');
const root = createRoot(container);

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
