import { useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';

import { ApiContext } from './api/ApiContext';
import { ApiError, createApiClient } from './api/client';
import type { Auth } from './auth/auth';
import { ArtistPage } from './artists/ArtistPage';
import { ConstellationPage } from './constellation/ConstellationPage';
import { DiscoveryPage } from './discovery/DiscoveryPage';
import { GenresPage } from './genres/GenresPage';
import { AddPage } from './library/AddPage';
import { ElementPage } from './library/ElementPage';
import { LibraryPage } from './library/LibraryPage';
import { CorrectionPage } from './listens/CorrectionPage';
import { CorrectionsPage } from './listens/CorrectionsPage';
import { HistoryPage } from './listens/HistoryPage';
import { UnmatchedPage } from './listens/UnmatchedPage';
import { SignInPage } from './pages/SignInPage';
import { ImportPage } from './takeout/ImportPage';
import { Layout } from './ui/Layout';
import { TrailProvider } from './ui/TrailProvider';

type Session = 'loading' | 'signed-in' | 'signed-out';

export function App({ auth }: { auth: Auth }) {
  const [session, setSession] = useState<Session>('loading');
  const [error, setError] = useState<string>();
  const api = useMemo(
    () =>
      createApiClient(auth, () => {
        setSession('signed-out');
      }),
    [auth],
  );

  useEffect(() => {
    let active = true;
    async function start() {
      if (!(await auth.restore())) {
        if (active) setSession('signed-out');
        return;
      }
      if (active) setSession('signed-in');
      try {
        await api.get('/api/me');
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
  }, [auth, api]);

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
    <ApiContext value={api}>
      {/* The filters of the library are read from the address: a delayed update loses letters. */}
      <BrowserRouter useTransitions={false}>
        {error && (
          <p role="alert" className="banner">
            {error}
          </p>
        )}
        <TrailProvider>
          <Routes>
            <Route element={<Layout onSignOut={signOut} />}>
              <Route path="/ecoutes" element={<HistoryPage />} />
              <Route path="/ecoutes/import" element={<ImportPage />} />
              <Route path="/ecoutes/non-reconnues" element={<UnmatchedPage />} />
              <Route path="/ecoutes/corrections" element={<CorrectionsPage />} />
              <Route path="/ecoutes/correction" element={<CorrectionPage />} />
              <Route path="/groupes/:id" element={<ArtistPage />} />
              <Route path="/albums/:id" element={<ElementPage kind="album" />} />
              <Route path="/morceaux/:id" element={<ElementPage kind="track" />} />
              <Route path="/bibliotheque" element={<LibraryPage />} />
              <Route path="/bibliotheque/ajout" element={<AddPage />} />
              <Route path="/bibliotheque/genres" element={<GenresPage />} />
              <Route path="/constellation" element={<ConstellationPage />} />
              <Route path="/decouverte" element={<DiscoveryPage />} />
              <Route path="*" element={<Navigate to="/ecoutes" replace />} />
            </Route>
          </Routes>
        </TrailProvider>
      </BrowserRouter>
    </ApiContext>
  );
}
