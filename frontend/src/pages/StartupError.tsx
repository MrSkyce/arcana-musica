export function StartupError() {
  return (
    <main className="centered">
      <h1>Arcana Musica</h1>
      <p role="alert">L’application n’a pas pu démarrer. Vérifiez votre réseau, puis réessayez.</p>
      <button
        type="button"
        onClick={() => {
          window.location.reload();
        }}
      >
        Réessayer
      </button>
    </main>
  );
}
