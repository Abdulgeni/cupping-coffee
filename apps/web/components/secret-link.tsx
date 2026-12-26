'use client';

import { type ReactNode, useState } from 'react';

/** A link that is shown only once. The secret sits after the # sign. */
export function SecretLink({
  path,
  token,
  label,
  children,
}: {
  path: string;
  token: string;
  label: string;
  children: ReactNode;
}) {
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');
  const link = `${window.location.origin}${path}#${token}`;
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => setCopied('yes'),
      () => setCopied('failed'),
    );
  return (
    <div className="secret-link" role="status">
      <p>{children}</p>
      <input aria-label={label} readOnly value={link} onFocus={(e) => e.target.select()} />
      <button type="button" className="button" onClick={copy}>
        {copied === 'yes' ? 'Copied' : 'Copy the link'}
      </button>
      {copied === 'failed' && <p>Copying is blocked here. Select the link and copy it yourself.</p>}
    </div>
  );
}
