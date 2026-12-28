import { marksOf, type Progress, STEPS, verdictName } from '@addis/contracts';

const SAYS = { done: 'done', next: 'next', open: 'not yet' };

/** How far a lot is, as four marks on a line. */
export function StepMarks({ progress }: { progress: Progress }) {
  const marks = marksOf(progress);
  return (
    <ol className="step-marks">
      {STEPS.map(({ id, name }, index) => {
        const mark = marks[index] ?? 'open';
        const isVerdict = id === 'decide' && progress.verdict !== null;
        return (
          <li key={id} data-mark={mark} data-verdict={isVerdict ? progress.verdict : undefined}>
            <i aria-hidden="true" />
            <span>{isVerdict && progress.verdict ? verdictName(progress.verdict) : name}</span>
            <span className="sr">: {SAYS[mark]}</span>
          </li>
        );
      })}
    </ol>
  );
}
