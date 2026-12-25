'use client';

import { type ReactNode, useEffect, useRef } from 'react';

type Props = {
  title: string;
  children: ReactNode;
  action: string;
  busy: boolean;
  error?: string;
  onConfirm: () => void;
  onClose: () => void;
};

export function Confirm({ title, children, action, busy, error, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} className="confirm" aria-labelledby="confirm-title" onClose={onClose}>
      <h2 id="confirm-title">{title}</h2>
      {children}
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      <div className="confirm-buttons">
        <button type="button" className="button" disabled={busy} onClick={onConfirm}>
          {busy ? 'One moment\u2026' : action}
        </button>
        <button type="button" className="link" onClick={() => dialog.current?.close()}>
          Go back
        </button>
      </div>
    </dialog>
  );
}
