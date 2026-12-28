'use client';

import { GuestLinkSchema, type SessionDetail } from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { problem, send } from '@/lib/send';
import { SecretLink } from './secret-link';

type Link = { name: string; token: string };

/**
 * People from outside the lab, such as a buyer. Each gets a link of their own and scores this
 * table without an account. The link is shown once.
 */
export function Guests({ session }: { session: SessionDetail }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [link, setLink] = useState<Link>();
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const guests = session.cuppers.filter((cupper) => cupper.isGuest);

  const ask = async (method: string, path: string, body?: unknown) => {
    setState({ busy: true });
    setLink(undefined);
    const answer = await send(method, `/v1/sessions/${session.id}/guests${path}`, body);
    if (!answer.ok) {
      const known = {
        409: 'This guest has scored already, so the scores stay. You can leave them out.',
        423: 'The scoring is closed.',
      };
      setState({ busy: false, error: problem(answer.status, known) });
      return;
    }
    setState({ busy: false });
    if (answer.data) {
      const made = GuestLinkSchema.parse(answer.data);
      setLink({ name: made.name, token: made.token });
    }
    router.refresh();
  };
  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setState({ busy: false, error: 'Write the name of the guest.' });
    void ask('POST', '', { id: crypto.randomUUID(), name: name.trim() }).then(() => setName(''));
  };

  return (
    <div className="guests">
      <h3>Guests</h3>
      <p className="hint">
        Somebody from outside the lab, such as a buyer, can score this table through a link of their
        own. They need no account, and they see nothing else.
      </p>
      {guests.length > 0 && (
        <ul>
          {guests.map((guest) => (
            <li key={guest.id}>
              <strong>{guest.name}</strong>
              <button
                type="button"
                className="link"
                disabled={state.busy}
                onClick={() => ask('POST', `/${guest.id}/link`)}
              >
                New link
              </button>
              {guest.locked === 0 && (
                <button
                  type="button"
                  className="link"
                  disabled={state.busy}
                  onClick={() => ask('DELETE', `/${guest.id}`)}
                >
                  Take off
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {link && (
        <SecretLink path="/guest" token={link.token} label={`The link for ${link.name}`}>
          Send this link to {link.name} yourself. It is shown only once. A new link stops this one.
        </SecretLink>
      )}
      <form onSubmit={add} className="guest-form">
        <label htmlFor="guest-name">Name of the guest</label>
        <div>
          <input
            id="guest-name"
            value={name}
            maxLength={60}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className="button outline" disabled={state.busy}>
            Make a link
          </button>
        </div>
      </form>
      {state.error && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
    </div>
  );
}
