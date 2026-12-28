import { findProtocol, ProtocolSchema, scoreSheet } from '@addis/protocols';
import { describe, expect, it } from 'vitest';
import { canDescribe, formToProtocol, NewFormSchema, type OwnFormContent } from '../src/index.js';
import shared from './forms.json' with { type: 'json' };

const form = shared.form as OwnFormContent;
const protocol = formToProtocol('own-test-form', 1, form);

describe('a form that a lab made', () => {
  it('becomes the form that the phone app is tested with', () => {
    expect(protocol).toEqual(shared.protocol);
    expect(ProtocolSchema.parse(protocol)).toEqual(protocol);
    expect(NewFormSchema.safeParse(form).success).toBe(true);
  });

  it('gives 100 for the top of every part, and less for a fault', () => {
    const sheet = (rating: number, mark: string) => ({
      protocolId: protocol.id,
      protocolVersion: 1,
      ratings: Object.fromEntries(['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => [id, rating])),
      cups: [
        { mark, failed: [] },
        { mark: 'same', failed: [] },
        { mark: 'same', failed: [] },
      ],
    });
    expect(scoreSheet(protocol, sheet(10, 'same'))).toMatchObject({ total: 100 });
    expect(scoreSheet(protocol, sheet(10, 'fault'))).toMatchObject({ total: 96 });
    expect(scoreSheet(protocol, sheet(shared.rating, 'same'))).toMatchObject({
      total: shared.total,
    });
  });

  it('is never mistaken for a standard form', () => {
    expect(findProtocol(protocol.id)).toBeUndefined();
    expect(canDescribe(protocol)).toBe(false);
  });
});
