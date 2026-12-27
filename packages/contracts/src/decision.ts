import { z } from 'zod';
import { type EcxGrading, type Grade, GradeSchema, judgeEcx } from './ecx.js';
import { type Grading, judgeGreen } from './green.js';

/**
 * What the lab decided about a lot, and what it knew at that moment. The phone app has the
 * same rules in `lib/core/decision.dart`, and `test/decision.json` checks both.
 */

export const VERDICTS = [
  { id: 'approved', name: 'Approved', action: 'Approve it' },
  { id: 'hold', name: 'On hold', action: 'Put it on hold' },
  { id: 'rejected', name: 'Rejected', action: 'Reject it' },
] as const;
export const VerdictSchema = z.enum(['approved', 'hold', 'rejected']);
export type LotVerdict = z.infer<typeof VerdictSchema>;
export const verdictName = (verdict: LotVerdict): string =>
  VERDICTS.find(({ id }) => id === verdict)?.name ?? verdict;

const known = z.string().min(1).max(64).nullable();
/** The newest things that somebody saw before deciding. Null for what did not exist. */
export const BasisSchema = z.strictObject({
  /** The coffee on a table with the newest blind score. */
  score: known,
  ecx: known,
  green: known,
});
export type Basis = z.infer<typeof BasisSchema>;

/** A copy, so an old decision still shows what it was based on. */
export const FactsSchema = z.object({
  score: z.object({ average: z.number(), cuppers: z.number().int(), form: z.string() }).nullable(),
  /** Null when there is no sheet, or when it is not complete. */
  ecx: z.object({ grade: GradeSchema, total: z.number().int() }).nullable(),
  green: z.object({ isWithin: z.boolean() }).nullable(),
});
export type Facts = z.infer<typeof FactsSchema>;

export const NewDecisionSchema = z.strictObject({
  /** Chosen by the sender. Sending it again after a lost answer makes no second decision. */
  id: z.uuid(),
  /** Milliseconds since it was decided, for a phone that had no internet. */
  ago: z
    .number()
    .int()
    .min(0)
    .max(90 * 24 * 60 * 60_000),
  verdict: VerdictSchema,
  reason: z.string().trim().min(1).max(500),
  basis: BasisSchema,
});
export type NewDecision = z.infer<typeof NewDecisionSchema>;

/** A decision is never changed. A new one takes its place, and the old one stays. */
export const DecisionSchema = z.object({
  id: z.string(),
  decidedAt: z.iso.datetime(),
  /** Null when the account was removed. */
  decidedBy: z.string().nullable(),
  verdict: VerdictSchema,
  reason: z.string(),
  basis: BasisSchema,
  facts: FactsSchema,
});
export type Decision = z.infer<typeof DecisionSchema>;

/** The parts of a lot that count for a decision. All of them newest first. */
export type Evidence = {
  gradings: Pick<Grading, 'id' | 'green'>[];
  ecx: Pick<EcxGrading, 'id' | 'sheet'>[];
  cuppings: {
    coffeeId: string;
    average: number | null;
    cuppers: number;
    form: { name: string };
  }[];
};

export function weigh({ gradings, ecx, cuppings }: Evidence): { basis: Basis; facts: Facts } {
  const [green] = gradings;
  const [sheet] = ecx;
  const scored = cuppings.find((cupping) => cupping.average !== null);
  const { grade, total } = sheet ? judgeEcx(sheet.sheet) : { grade: null, total: 0 };
  return {
    basis: { score: scored?.coffeeId ?? null, ecx: sheet?.id ?? null, green: green?.id ?? null },
    facts: {
      score:
        scored && scored.average !== null
          ? { average: scored.average, cuppers: scored.cuppers, form: scored.form.name }
          : null,
      ecx: grade === null ? null : { grade, total },
      green: green ? { isWithin: judgeGreen(green.green).reasons.length === 0 } : null,
    },
  };
}

export const FACTS = { score: 'Blind score', ecx: 'ECX grade', green: 'Green beans' } as const;
export type Fact = keyof typeof FACTS;
const FACT_IDS = Object.keys(FACTS) as Fact[];

/** What is newer than a decision. */
export const newerThan = (basis: Basis, now: Basis): Fact[] =>
  FACT_IDS.filter((fact) => basis[fact] !== now[fact]);

export type FactCell = { fact: Fact; value: string; note: string; isBad: boolean };

const shortGrade = (grade: Grade) => (grade === 'UG' ? 'Under grade' : `Grade ${grade}`);

/** The facts in words, for the three places next to each other. */
export function factCells({ score, ecx, green }: Facts): FactCell[] {
  return [
    {
      fact: 'score',
      value: score ? score.average.toFixed(2) : 'None yet',
      note: score
        ? `${score.cuppers} blind cupper${score.cuppers === 1 ? '' : 's'}, ${score.form}`
        : 'Nobody cupped it blind',
      isBad: false,
    },
    {
      fact: 'ecx',
      value: ecx ? shortGrade(ecx.grade) : 'None yet',
      note: ecx ? `${ecx.total} of 100 points, calculated` : 'No complete sheet',
      isBad: ecx?.grade === 'UG',
    },
    {
      fact: 'green',
      value: green ? (green.isWithin ? 'Within' : 'Over') : 'None yet',
      note: green ? 'The limits of the SCA' : 'Nobody graded them',
      isBad: green?.isWithin === false,
    },
  ];
}

/** The same facts in one line, for an older decision. */
export function sayFacts(facts: Facts): string {
  const { score, ecx, green } = facts;
  return `${[
    score ? `blind score ${score.average.toFixed(2)}` : 'no blind score',
    ecx ? `ECX ${shortGrade(ecx.grade).toLowerCase()}` : 'no ECX grade',
    green ? `green beans ${green.isWithin ? 'within' : 'over'} the limits` : 'no green grading',
  ].join(', ')}.`.replace(/^./, (letter) => letter.toUpperCase());
}
