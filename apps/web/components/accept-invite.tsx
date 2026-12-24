'use client';

import { type Invite, InviteSchema } from '@addis/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { problem, send } from '@/lib/send';
import { Field } from './field';
import { GoogleButton } from './google-button';

type State =
  | { status: 'loading' }
  | { status: 'closed'; message: string }
  | { status: 'open'; token: string; invite: Invite; busy: boolean; error?: string };

const CLOSED = 'This link was used, cancelled or is too old. Ask your lab admin for a new one.';

export function AcceptInvite({ google }: { google: boolean }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    // The secret sits after the # sign, so it never reaches a server log.
    const token = window.location.hash.slice(1);
    send('POST', '/v1/invites/find', { token }).then((answer) => {
      const invite = InviteSchema.safeParse(answer.ok ? answer.data : null);
      setState(
        invite.success
          ? { status: 'open', token, invite: invite.data, busy: false }
          : {
              status: 'closed',
              message: problem(answer.ok ? 0 : answer.status, { 400: CLOSED, 410: CLOSED }),
            },
      );
    });
  }, []);

  if (state.status === 'loading') return <p role="status">Checking your invite{'\u2026'}</p>;
  if (state.status === 'closed') {
    return (
      <p className="problem" role="alert">
        {state.message}
      </p>
    );
  }

  const { token, invite, busy, error } = state;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    setState({ status: 'open', token, invite, busy: true });
    const accepted = await send('POST', '/v1/invites/accept', {
      token,
      name: String(form.get('name')),
      password,
    });
    if (!accepted.ok) {
      const message = problem(accepted.status, { 410: CLOSED });
      return setState({ status: 'open', token, invite, busy: false, error: message });
    }
    const signedIn = await send('POST', '/auth/sign-in/email', { email: invite.email, password });
    window.location.assign(signedIn.ok ? '/' : '/sign-in');
  };

  return (
    <>
      <p className="lead">
        You are invited as a {invite.role}, with {invite.email}.
      </p>
      <form className="form" onSubmit={submit}>
        <input type="hidden" name="username" autoComplete="username" value={invite.email} />
        <Field id="name" label="Your name" autoComplete="name" maxLength={80} required />
        <Field
          id="password"
          label="New password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          hint="10 or more characters"
          required
        />
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="button" disabled={busy}>
          {busy ? 'Joining\u2026' : 'Join the lab'}
        </button>
      </form>
      {google && (
        <div className="other-way">
          <p>If {invite.email} is a Google account, you can skip the password.</p>
          <GoogleButton next="/" />
        </div>
      )}
    </>
  );
}
