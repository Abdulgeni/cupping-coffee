'use client';

import { useState } from 'react';
import { send } from '@/lib/send';

export function SignOut() {
  const [text, setText] = useState('Sign out');
  const go = async () => {
    setText('Signing out\u2026');
    const answer = await send('POST', '/auth/sign-out', {});
    if (answer.ok) window.location.assign('/');
    else setText('Try signing out again');
  };
  return (
    <button type="button" className="link" onClick={go}>
      {text}
    </button>
  );
}
