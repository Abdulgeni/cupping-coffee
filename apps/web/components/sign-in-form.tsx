'use client';

import { type FormEvent, useState } from 'react';
import { problem, send } from '@/lib/send';
import { Field } from './field';

export function SignInForm({ next }: { next: string }) {
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setState({ busy: true });
    const answer = await send('POST', '/auth/sign-in/email', {
      email: String(form.get('email')).trim(),
      password: String(form.get('password')),
    });
    if (answer.ok) window.location.assign(next);
    else {
      const wrong = 'The email or the password is not right.';
      setState({ busy: false, error: problem(answer.status, { 400: wrong, 401: wrong }) });
    }
  };
  return (
    <form className="form" onSubmit={submit}>
      <Field id="email" label="Email" type="email" autoComplete="username" required />
      <Field
        id="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        required
      />
      {state.error && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="button" disabled={state.busy}>
        {state.busy ? 'Signing in\u2026' : 'Sign in'}
      </button>
    </form>
  );
}
