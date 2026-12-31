export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <>
      <p role="alert" className="error">
        {message}
      </p>
      <button type="button" className="secondary" onClick={onRetry}>
        Réessayer
      </button>
    </>
  );
}
