'use client';

import { Retry } from '@/components/retry';

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <main className="message" role="alert">
      <h1>This page did not load</h1>
      <p>The server or its database did not answer. Wait a moment, then try again.</p>
      <Retry onRetry={reset} />
    </main>
  );
}
