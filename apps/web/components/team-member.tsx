'use client';

import {
  type Member,
  type PasswordLink,
  PasswordLinkSchema,
  type Role,
  RoleSchema,
} from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { type FormEvent, useId, useState } from 'react';
import { problem, send } from '@/lib/send';
import { ROLES } from '@/lib/words';
import { Confirm } from './confirm';
import { SecretLink } from './secret-link';

const KNOWN = {
  403: 'Only an admin can do this, and you are not one any more.',
  404: 'This person is not in the team any more.',
};

type State = { busy?: 'role' | 'link' | 'remove'; error?: string; note?: string };

/** One person in the list. An admin can open it to change something. */
export function TeamMember({ member, isMe }: { member: Member; isMe: boolean }) {
  const router = useRouter();
  const panel = useId();
  const [isOpen, setOpen] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const [role, setRole] = useState<Role>(member.role);
  const [link, setLink] = useState<PasswordLink>();
  const [state, setState] = useState<State>({});
  const path = `/v1/members/${encodeURIComponent(member.id)}`;

  const toggle = () => {
    setOpen(!isOpen);
    setRole(member.role);
    setLink(undefined);
    setState({});
  };
  const saveRole = async (event: FormEvent) => {
    event.preventDefault();
    setState({ busy: 'role' });
    const answer = await send('PATCH', path, { role });
    if (!answer.ok) return setState({ error: problem(answer.status, KNOWN) });
    setState({ note: `${member.name} is a ${role} now.` });
    router.refresh();
  };
  const makeLink = async () => {
    setState({ busy: 'link' });
    const answer = await send('POST', `${path}/password-link`, {});
    const made = PasswordLinkSchema.safeParse(answer.ok ? answer.data : null);
    if (!made.success) {
      return setState({ error: problem(answer.ok ? 0 : answer.status, KNOWN) });
    }
    setState({});
    setLink(made.data);
  };
  const remove = async () => {
    setState({ busy: 'remove' });
    const answer = await send('DELETE', path);
    if (!answer.ok && answer.status !== 404) {
      return setState({ error: problem(answer.status, KNOWN) });
    }
    setAsking(false);
    router.refresh();
  };

  return (
    <li>
      <span>
        <strong>{member.name}</strong>
        {member.email}
      </span>
      <em>{member.role}</em>
      {isMe ? (
        <span className="is-me">You</span>
      ) : (
        <button
          type="button"
          className="link"
          aria-expanded={isOpen}
          aria-controls={panel}
          onClick={toggle}
        >
          {isOpen ? 'Close' : 'Change'}
          <span className="sr"> {member.name}</span>
        </button>
      )}
      {isOpen && (
        <div className="member-panel" id={panel}>
          <form onSubmit={saveRole}>
            <fieldset>
              <legend>Role</legend>
              {RoleSchema.options.toReversed().map((option) => (
                <label key={option}>
                  <input
                    type="radio"
                    name="role"
                    value={option}
                    checked={role === option}
                    onChange={() => setRole(option)}
                  />
                  {ROLES[option]}
                </label>
              ))}
            </fieldset>
            <button
              type="submit"
              className="button outline"
              disabled={role === member.role || state.busy !== undefined}
            >
              {state.busy === 'role' ? 'Saving\u2026' : 'Save the role'}
            </button>
          </form>
          {state.note && <p role="status">{state.note}</p>}
          {state.error && !isAsking && (
            <p className="problem" role="alert">
              {state.error}
            </p>
          )}
          {link ? (
            <SecretLink
              key={link.token}
              path="/new-password"
              token={link.token}
              label="Password link"
            >
              Send this link only to <strong>{member.name}</strong>. It works once, for 24 hours,
              and is not shown again. The old password works until then.
            </SecretLink>
          ) : (
            <button
              type="button"
              className="link"
              disabled={state.busy !== undefined}
              onClick={makeLink}
            >
              {state.busy === 'link' ? 'Making the link\u2026' : 'Make a new password link'}
            </button>
          )}
          <button
            type="button"
            className="link danger"
            disabled={state.busy !== undefined}
            onClick={() => {
              setState({});
              setAsking(true);
            }}
          >
            Remove from the team
          </button>
        </div>
      )}
      {isAsking && (
        <Confirm
          title={`Remove ${member.name}?`}
          action="Remove"
          busy={state.busy === 'remove'}
          error={state.error}
          onConfirm={remove}
          onClose={() => setAsking(false)}
        >
          <p>
            They are signed out everywhere at once. Their scores stay in the old results, and you
            can invite them again later.
          </p>
          <p>
            If they set a table that is not revealed yet, it becomes yours. You will see its names,
            so your own scores on it will not count.
          </p>
        </Confirm>
      )}
    </li>
  );
}
