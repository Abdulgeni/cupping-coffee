'use client';

import { type SharedReport, SharedReportSchema, seedOfCode } from '@addis/contracts';
import { findNote, noteColors } from '@addis/protocols';
import { useEffect, useState } from 'react';
import { problem, send } from '@/lib/send';
import { dateOf, plural } from '@/lib/words';
import spoons from '@/photos/spoons.jpg';
import { Bowl } from './bowl';
import { PageTop } from './page-top';

type Seen = { report: SharedReport; token: string };

/** The page of a buyer. The secret stays after the # sign, so the link can be kept. */
export function SharedReportPage() {
  const [seen, setSeen] = useState<Seen>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let isGone = false;
    const load = () => {
      const token = window.location.hash.slice(1);
      setSeen(undefined);
      setError(undefined);
      if (!token) return setError('This page needs the whole link.');
      void send('POST', '/v1/shared-report', { token }).then((answer) => {
        if (isGone) return;
        if (answer.ok) return setSeen({ report: SharedReportSchema.parse(answer.data), token });
        const known = { 400: 'This page needs the whole link.' };
        const gone = 'This link does not work anymore. Ask the sender for a new one.';
        setError(problem(answer.status, { ...known, 404: gone }));
      });
    };
    load();
    // Another link in the same tab changes only what stands after the #.
    window.addEventListener('hashchange', load);
    return () => {
      isGone = true;
      window.removeEventListener('hashchange', load);
    };
  }, []);

  if (!seen) {
    return (
      <div className="page shared-wait" aria-live="polite">
        <h1>{error ? 'This report does not open' : 'Opening the report'}</h1>
        <p className={error ? 'problem' : undefined}>{error ?? 'One moment\u2026'}</p>
      </div>
    );
  }
  const { report, token } = seen;
  return (
    <>
      <PageTop photo={spoons} focus="50% 60%" title={report.name} lead={report.place} />
      <Report report={report} token={token} />
    </>
  );
}

function Report({ report, token }: Seen) {
  const { notes, scores, cups, cuppers } = report;
  return (
    <div className="page coffee">
      <section className="coffee-score">
        <Bowl seed={seedOfCode(report.code)} pixels={560} colors={noteColors(notes)} />
        {scores && <strong>{scores.average.toFixed(2)}</strong>}
        <p>
          {scores ? 'Scored' : 'Tasted'} by {plural(cuppers, 'cupper')}
        </p>
        {cups.total > 0 && (
          <p>
            {cups.clean} of {cups.total} cups were clean and even
          </p>
        )}
        {notes.length > 0 && (
          <ul className="note-list">
            {notes.map((id) => (
              <li key={id}>
                <i style={{ background: findNote(id)?.color }} />
                {findNote(id)?.name}
              </li>
            ))}
          </ul>
        )}
        <Download token={token} name={report.name} />
      </section>
      <section>
        {report.facts.length > 0 && (
          <>
            <h2>The lot</h2>
            <ul className="shared-facts">
              {report.facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          </>
        )}
        {report.described && (
          <>
            <h2>In the cup</h2>
            <p className="shared-words">{report.described}</p>
          </>
        )}
        {scores && (
          <>
            <h2>Profile</h2>
            <ul className="shared-profile">
              {scores.profile.map(({ label, value, min, max, step }) => (
                <li key={label}>
                  <span>{label}</span>
                  <i aria-hidden="true">
                    <b style={{ width: `${((value - min) / (max - min)) * 100}%` }} />
                  </i>
                  <strong>{value.toFixed(step < 1 ? 2 : 1)}</strong>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="shared-small">
          {report.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p>This link works until {dateOf(report.expiresAt)}.</p>
        </div>
      </section>
    </div>
  );
}

function Download({ token, name }: { token: string; name: string }) {
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const download = async () => {
    setState({ busy: true });
    try {
      const response = await fetch('/api/v1/shared-report/pdf', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) return setState({ busy: false, error: problem(response.status) });
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `${name.replace(/[/\\:*?"<>|]+/g, '-')} cupping report.pdf`;
      link.click();
      // Some phones read the file a moment after the tap.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setState({ busy: false });
    } catch {
      setState({ busy: false, error: problem(0) });
    }
  };
  return (
    <>
      <button type="button" className="button" disabled={state.busy} onClick={download}>
        {state.busy ? 'Drawing the report\u2026' : 'Download the PDF report'}
      </button>
      {state.error && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
    </>
  );
}
