'use client';

import type { SessionChange, SessionDetail } from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { problem, send } from '@/lib/send';
import { Confirm } from './confirm';
import { Field } from './field';
import { PlanFields, readPlan } from './table-fields';

/** The name, the date and what it is for. The coffees and the panel stay as they are. */
export function ChangeSession({ session }: { session: SessionDetail }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [isOpen, setOpen] = useState(false);
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });

  const save = async () => {
    if (!form.current?.reportValidity()) return;
    const fields = new FormData(form.current);
    const change: SessionChange = { name: String(fields.get('name')), ...readPlan(fields) };
    setState({ busy: true });
    const answer = await send('PATCH', `/v1/sessions/${session.id}`, change);
    if (!answer.ok) return setState({ busy: false, error: problem(answer.status) });
    setState({ busy: false });
    setOpen(false);
    router.refresh();
  };

  return (
    <>
      <button type="button" className="button quiet" onClick={() => setOpen(true)}>
        Change the details
      </button>
      {isOpen && (
        <Confirm
          title="Change the details"
          action="Save them"
          busy={state.busy}
          error={state.error}
          onConfirm={save}
          onClose={() => setOpen(false)}
        >
          <form
            ref={form}
            className="form"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <Field
              id="name"
              label="Session name"
              defaultValue={session.name}
              maxLength={80}
              required
            />
            <PlanFields category={session.category} heldAt={session.heldAt} />
          </form>
        </Confirm>
      )}
    </>
  );
}
