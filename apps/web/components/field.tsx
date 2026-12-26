import type { InputHTMLAttributes } from 'react';

type Props = InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; hint?: string };

export function Field({ id, label, hint, ...input }: Props) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}

export function NewPasswordField() {
  return (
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
  );
}
