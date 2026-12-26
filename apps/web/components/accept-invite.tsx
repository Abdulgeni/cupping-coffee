'use client';

import { InviteSchema } from '@addis/contracts';
import { type FormEvent, useState } from 'react';
import { send } from '@/lib/send';
import { linkProblem, useLink } from '@/lib/use-link';
import { Field, NewPasswordField } from './field';
import { GoogleButton } from './google-button';
import { LinkState } from './link-state';

export function AcceptInvite({ google }: { google: boolean }) {
  const link = useLink('/v1/invites/find', InviteSchema);
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  if (link.status !== 'open') return <LinkState link={link} />;

  const { token, found: invite } = link;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    setState({ busy: true });
    const accepted = await send('POST', '/v1/invites/accept', {
      token,
      name: String(form.get('name')),
      password,
    });
    if (!accepted.ok) return setState({ busy: false, error: linkProblem(accepted.status) });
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
        <NewPasswordField />
        {state.error && (
          <p className="problem" role="alert">
            {state.error}
          </p>
        )}
        <button type="submit" className="button" disabled={state.busy}>
          {state.busy ? 'Joining\u2026' : 'Join the lab'}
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
