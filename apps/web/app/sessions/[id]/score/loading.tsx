export default function Loading() {
  return (
    <main className="sheet" role="status" aria-label="Loading the form">
      <div className="sheet-top" />
      <div className="sheet-body">
        <div className="skeleton skeleton-tall" />
        <div className="skeleton skeleton-tall" />
      </div>
    </main>
  );
}
