/** What people see while their link is checked, or when it does not work. */
export function LinkState({
  link,
}: {
  link: { status: 'loading' } | { status: 'closed'; message: string };
}) {
  if (link.status === 'loading') return <p role="status">Checking your link{'\u2026'}</p>;
  return (
    <p className="problem" role="alert">
      {link.message}
    </p>
  );
}
