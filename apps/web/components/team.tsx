'use client';

import {
  type CreatedInvite,
  CreatedInviteSchema,
  type Invite,
  type Member,
  RoleSchema,
} from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { problem, send } from '@/lib/send';
import { ROLES } from '@/lib/words';
import { Field } from './field';
import { SecretLink } from './secret-link';
import { TeamMember } from './team-member';

const date = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', timeZone: 'UTC' });

type Props = { members: Member[]; invites: Invite[]; myId: string };

export function Team({ members, invites, myId }: Props) {
  const router = useRouter();
  const [made, setMade] = useState<CreatedInvite>();
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });

  const invite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    setState({ busy: true });
    setMade(undefined);
    const answer = await send('POST', '/v1/invites', {
      email: String(form.get('email')),
      role: form.get('role'),
    });
    const created = CreatedInviteSchema.safeParse(answer.ok ? answer.data : null);
    if (!created.success) {
      const known = {
        400: 'Check the email address.',
        409: 'This person is already in the team.',
      };
      return setState({ busy: false, error: problem(answer.ok ? 0 : answer.status, known) });
    }
    setState({ busy: false });
    setMade(created.data);
    target.reset();
    router.refresh();
  };

  const cancel = async (id: string) => {
    const answer = await send('DELETE', `/v1/invites/${encodeURIComponent(id)}`);
    if (!answer.ok && answer.status !== 404) {
      return setState({ busy: false, error: problem(answer.status) });
    }
    if (made?.id === id) setMade(undefined);
    router.refresh();
  };

  return (
    <div className="team">
      <section>
        <h2>In the lab</h2>
        <ul className="people">
          {members.map((member) => (
            <TeamMember key={member.id} member={member} isMe={member.id === myId} />
          ))}
        </ul>
        <h2>Waiting to join</h2>
        {invites.length === 0 ? (
          <p className="hint">No open invites.</p>
        ) : (
          <ul className="people">
            {invites.map((item) => (
              <li key={item.id}>
                <span>
                  <strong>{item.email}</strong>
                  {item.role}, until {date.format(new Date(item.expiresAt))}
                </span>
                <button type="button" className="link" onClick={() => cancel(item.id)}>
                  Cancel<span className="sr"> the invite for {item.email}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>Invite someone</h2>
        <form className="form" onSubmit={invite}>
          <Field id="email" label="Email" type="email" autoComplete="off" required />
          <div className="field">
            <label htmlFor="role">Role</label>
            <select id="role" name="role" defaultValue="cupper">
              {RoleSchema.options.toReversed().map((role) => (
                <option key={role} value={role}>
                  {ROLES[role]}
                </option>
              ))}
            </select>
          </div>
          {state.error && (
            <p className="problem" role="alert">
              {state.error}
            </p>
          )}
          <button type="submit" className="button" disabled={state.busy}>
            {state.busy ? 'Making the link\u2026' : 'Make an invite link'}
          </button>
        </form>
        {made && (
          <SecretLink key={made.id} path="/invite" token={made.token} label="Invite link">
            Send this link only to <strong>{made.email}</strong>. It works once, for 7 days, and is
            not shown again.
          </SecretLink>
        )}
      </section>
    </div>
  );
}
