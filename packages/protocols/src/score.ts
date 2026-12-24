import type { Protocol, Score, Sheet } from './schema.js';

/** The sheet does not fit the form: a wrong rating, cup count, mark or type. */
export class InvalidSheetError extends Error {
  override name = 'InvalidSheetError';
}

const fail = (message: string): never => {
  throw new InvalidSheetError(message);
};

/** Rounds to the nearest step. Exact halves go up, as in the SCA-104 table. */
const roundTo = (value: number, step: number): number => Math.floor(value / step + 0.5) * step;

export function scoreSheet(protocol: Protocol, sheet: Sheet): Score {
  if (sheet.protocolId !== protocol.id || sheet.protocolVersion !== protocol.version) {
    fail(`The sheet was made for ${sheet.protocolId} version ${sheet.protocolVersion}`);
  }
  if (sheet.cups.length !== protocol.cups) {
    fail(`Expected ${protocol.cups} cups, got ${sheet.cups.length}`);
  }

  const checks = protocol.sections.filter((s) => s.kind === 'cupCheck').map((s) => s.id);
  const scales = protocol.sections.filter((s) => s.kind === 'scale').map((s) => s.id);
  for (const key of Object.keys(sheet.ratings)) {
    if (!scales.includes(key)) fail(`Unknown section: ${key}`);
  }
  for (const cup of sheet.cups) {
    if (cup.mark !== 'same' && !protocol.marks.some((m) => m.id === cup.mark)) {
      fail(`Unknown cup mark: ${cup.mark}`);
    }
    for (const check of cup.failed) {
      if (!checks.includes(check)) fail(`Unknown cup check: ${check}`);
    }
  }

  const missing: string[] = [];
  let points = 0;
  for (const section of protocol.sections) {
    if (section.kind === 'cupCheck') {
      const passed = sheet.cups.filter((cup) => !cup.failed.includes(section.id)).length;
      points += passed * section.pointsPerCup;
      continue;
    }
    const rating = sheet.ratings[section.id];
    if (rating === undefined) {
      missing.push(section.id);
      continue;
    }
    const steps = (rating - section.min) / section.step;
    if (rating < section.min || rating > section.max || !Number.isInteger(steps)) {
      fail(`${section.label} must be ${section.min} to ${section.max} in steps of ${section.step}`);
    }
    points += rating;
  }

  let deductions = 0;
  let typed = false;
  for (const mark of protocol.marks) {
    const count = sheet.cups.filter((cup) => cup.mark === mark.id).length;
    if (count === 0) continue;
    deductions += count * mark.deduct;
    const everyCup = count === protocol.cups;
    if (mark.also && !(mark.alsoUnlessEveryCup && everyCup)) {
      const other = protocol.marks.find((m) => m.id === mark.also);
      deductions += count * (other?.deduct ?? 0);
    }
    if (mark.types) {
      typed = true;
      if (sheet.defectType === undefined) missing.push('defectType');
      else if (!mark.types.includes(sheet.defectType)) {
        fail(`Unknown defect type: ${sheet.defectType}`);
      }
    }
  }
  if (!typed && sheet.defectType !== undefined) fail('A defect type needs a defective cup');

  if (missing.length > 0) return { status: 'incomplete', missing };
  const raw = points * protocol.total.weight + protocol.total.offset - deductions;
  return { status: 'complete', total: roundTo(raw, protocol.total.roundTo), deductions };
}
