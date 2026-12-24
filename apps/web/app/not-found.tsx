import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="message">
      <h1>This page does not exist</h1>
      <p>The link may be old, or the form may have a different name.</p>
      <Link href="/" className="button">
        Go to the start
      </Link>
    </main>
  );
}
