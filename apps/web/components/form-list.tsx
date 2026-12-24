import type { Protocol } from '@addis/protocols';
import Link from 'next/link';
import { listProtocols } from '@/lib/api';
import { Retry } from './retry';

export function FormListSkeleton() {
  return (
    <div className="forms" role="status" aria-label="Loading the forms">
      <div className="form-card skeleton" />
      <div className="form-card skeleton" />
    </div>
  );
}

const describe = (protocol: Protocol) => {
  const checks = protocol.sections.filter((s) => s.kind === 'cupCheck').length;
  const ratings = protocol.sections.length - checks;
  return `${ratings} ratings${checks ? `, ${checks} checks on each cup` : ''}, ${protocol.cups} cups`;
};

export async function FormList() {
  let protocols: Protocol[];
  try {
    protocols = await listProtocols();
  } catch (error) {
    console.error('Could not load the forms', error);
    return (
      <div className="notice" role="alert">
        <p>The forms could not be loaded. Wait a moment, then try again.</p>
        <Retry />
      </div>
    );
  }
  if (protocols.length === 0) {
    return <p className="notice">There are no scoring forms yet.</p>;
  }
  return (
    <ul className="forms">
      {protocols.map((protocol) => (
        <li key={protocol.id}>
          <Link href={`/score/${protocol.id}`} className="form-card">
            <strong>{protocol.name}</strong>
            <span>{describe(protocol)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
