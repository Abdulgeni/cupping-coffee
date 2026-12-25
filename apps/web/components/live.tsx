'use client';

import { type SessionDetail, SessionDetailSchema } from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { send } from '@/lib/send';

const EVERY_MS = 4000;

/**
 * Draws the page again when the session changed. It asks first, because a refresh
 * during a short outage would replace the table with the error page.
 */
export function Live({ session }: { session: SessionDetail }) {
  const router = useRouter();
  const seen = JSON.stringify(session);
  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      const answer = await send('GET', `/v1/sessions/${session.id}`);
      const now = SessionDetailSchema.safeParse(answer.ok ? answer.data : null);
      if (now.success && JSON.stringify(now.data) !== seen) router.refresh();
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [router, session.id, seen]);
  return null;
}
