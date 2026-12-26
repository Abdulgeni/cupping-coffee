'use client';

import { PasswordOwnerSchema } from '@addis/contracts';
import { type FormEvent, useState } from 'react';
import { send } from '@/lib/send';
import { linkProblem, useLink } from '@/lib/use-link';
import { NewPasswordField } from './field';
import { LinkState } from './link-state';

export function NewPassword() {
  const link = useLink('/v1/passwords/find', PasswordOwnerSchema);
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  if (link.status !== 'open') return <LinkState link={link} />;

  const { token, found: owner } = link;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password'));
    setState({ busy: true });
    const saved = await send('POST', '/v1/passwords', { token, password });
    if (!saved.ok) return setState({ busy: false, error: linkProblem(saved.status) });
    const signedIn = await send('POST', '/auth/sign-in/email', { email: owner.email, password });
    window.location.assign(signedIn.ok ? '/' : '/sign-in');
  };

  return (
    <>
      <p className="lead">
        For {owner.name}, {owner.email}. Every phone and computer that is still signed in will ask
        for the new one.
      </p>
      <form className="form" onSubmit={submit}>
        <input type="hidden" name="username" autoComplete="username" value={owner.email} />
        <NewPasswordField />
        {state.error && (
          <p className="problem" role="alert">
            {state.error}
          </p>
        )}
        <button type="submit" className="button" disabled={state.busy}>
          {state.busy ? 'Saving\u2026' : 'Save and sign in'}
        </button>
      </form>
    </>
  );
}
