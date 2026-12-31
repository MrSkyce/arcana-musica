import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';

import { ApiError, createApiClient } from './api/client';
import type { Auth } from './auth/auth';
import { SignInPage } from './pages/SignInPage';
import { UpcomingPage } from './pages/UpcomingPage';
import { Layout } from './ui/Layout';

type Session = 'loading' | 'signed-in' | 'signed-out';

export function App({ auth }: { auth: Auth }) {
  const [session, setSession] = useState<Session>('loading');
  const [error, setError] = useState<string>();

  useEffect(() => {
    let active = true;
    const signedOut = () => {
      if (active) setSession('signed-out');
    };

    async function start() {
      if (!(await auth.restore())) {
        signedOut();
        return;
      }
      if (active) setSession('signed-in');
      try {
        await createApiClient(auth, signedOut).get('/api/me');
      } catch (cause) {
        // Signed out and offline have their own display.
        const shown = cause instanceof ApiError && cause.kind !== 'signed-out';
        if (active && shown && navigator.onLine) setError(cause.message);
      }
    }

    void start();
    return () => {
      active = false;
    };
  }, [auth]);

  if (session === 'loading') {
    return (
      <main className="centered">
        <p role="status">Chargement…</p>
      </main>
    );
  }
  if (session === 'signed-out') return <SignInPage onSignIn={() => auth.signIn()} />;

  const signOut = () => {
    void auth.signOut().then(() => {
      setSession('signed-out');
    });
  };

  return (
    <BrowserRouter>
      {error && (
        <p role="alert" className="banner">
          {error}
        </p>
      )}
      <Routes>
        <Route element={<Layout onSignOut={signOut} />}>
          <Route path="/ecoutes" element={<UpcomingPage title="Écoutes" />} />
          <Route path="/bibliotheque" element={<UpcomingPage title="Bibliothèque" />} />
          <Route path="/constellation" element={<UpcomingPage title="Constellation" />} />
          <Route path="/decouverte" element={<UpcomingPage title="Découverte" />} />
          <Route path="*" element={<Navigate to="/ecoutes" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
