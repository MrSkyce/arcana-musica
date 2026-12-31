import { useState } from 'react';

export function SignInPage({ onSignIn }: { onSignIn: () => Promise<void> }) {
  const [failed, setFailed] = useState(false);

  function signIn() {
    setFailed(false);
    onSignIn().catch(() => {
      setFailed(true);
    });
  }

  return (
    <main className="centered">
      <img src="/icon.svg" alt="" width="96" height="96" />
      <h1>Arcana Musica</h1>
      <button type="button" onClick={signIn}>
        Se connecter
      </button>
      {failed && (
        <p role="alert">La connexion n’a pas pu démarrer. Vérifiez votre réseau, puis réessayez.</p>
      )}
    </main>
  );
}
