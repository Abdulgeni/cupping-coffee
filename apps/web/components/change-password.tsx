'use client';

import { type FormEvent, useState } from 'react';
import { problem, send } from '@/lib/send';
import { Field, NewPasswordField } from './field';

export function ChangePassword({ email }: { email: string }) {
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [isDone, setDone] = useState(false);

  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const typed = new FormData(form);
    setBusy(true);
    setError('');
    setDone(false);
    const answer = await send('POST', '/auth/change-password', {
      currentPassword: typed.get('current'),
      newPassword: typed.get('password'),
      // A phone that was lost must not stay signed in with the old password.
      revokeOtherSessions: true,
    });
    setBusy(false);
    if (answer.ok) {
      form.reset();
      setDone(true);
    } else {
      setError(
        problem(answer.status, {
          400: 'The current password is not right. If you only ever signed in with Google, ask an admin for a password link.',
        }),
      );
    }
  }

  return (
    <form className="form" onSubmit={change}>
      <h2>Change your password</h2>
      <p className="hint">You stay signed in here. Every other place is signed out.</p>
      {/* Lets a password manager know whose password this is. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <Field
        id="current"
        label="Current password"
        type="password"
        autoComplete="current-password"
        required
      />
      <NewPasswordField />
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      {isDone && <p role="status">Your password is changed.</p>}
      <button type="submit" className="button" disabled={isBusy}>
        {isBusy ? 'Saving' : 'Change password'}
      </button>
    </form>
  );
}
