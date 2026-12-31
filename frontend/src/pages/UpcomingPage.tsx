export function UpcomingPage({ title }: { title: string }) {
  return (
    <section>
      <h1>{title}</h1>
      <p className="muted">Cet écran arrive bientôt.</p>
    </section>
  );
}
