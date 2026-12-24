import type { Protocol, Sheet } from '@addis/protocols';

export type SheetState = { sheet: Sheet; active: string };

export type SheetAction =
  | { type: 'select'; section: string }
  | { type: 'rate'; section: string; value: number; advance: boolean }
  | { type: 'nextMark'; cup: number }
  | { type: 'toggleCheck'; cup: number; section: string }
  | { type: 'defectType'; value: string }
  | { type: 'clear' };

const scaleIds = (protocol: Protocol) =>
  protocol.sections.filter((s) => s.kind === 'scale').map((s) => s.id);

export function emptySheet(protocol: Protocol): SheetState {
  return {
    active: scaleIds(protocol)[0] ?? '',
    sheet: {
      protocolId: protocol.id,
      protocolVersion: protocol.version,
      ratings: {},
      cups: Array.from({ length: protocol.cups }, () => ({ mark: 'same', failed: [] })),
    },
  };
}

export const sheetReducer =
  (protocol: Protocol) =>
  (state: SheetState, action: SheetAction): SheetState => {
    const { sheet } = state;
    switch (action.type) {
      case 'select':
        return { ...state, active: action.section };
      case 'rate': {
        const isNew = sheet.ratings[action.section] === undefined;
        const ratings = { ...sheet.ratings, [action.section]: action.value };
        const next = scaleIds(protocol).find((id) => ratings[id] === undefined);
        return {
          active: action.advance && isNew && next ? next : state.active,
          sheet: { ...sheet, ratings },
        };
      }
      case 'nextMark': {
        const order = ['same', ...protocol.marks.map((m) => m.id)];
        const cups = sheet.cups.map((cup, i) =>
          i === action.cup
            ? { ...cup, mark: order[(order.indexOf(cup.mark) + 1) % order.length] ?? 'same' }
            : cup,
        );
        const stillTyped = protocol.marks.some((m) => m.types && cups.some((c) => c.mark === m.id));
        const { defectType, ...rest } = sheet;
        return {
          ...state,
          sheet: { ...rest, cups, ...(stillTyped && defectType ? { defectType } : {}) },
        };
      }
      case 'toggleCheck': {
        const cups = sheet.cups.map((cup, i) => {
          if (i !== action.cup) return cup;
          const failed = cup.failed.includes(action.section)
            ? cup.failed.filter((id) => id !== action.section)
            : [...cup.failed, action.section];
          return { ...cup, failed };
        });
        return { ...state, sheet: { ...sheet, cups } };
      }
      case 'defectType':
        return { ...state, sheet: { ...sheet, defectType: action.value } };
      case 'clear':
        return emptySheet(protocol);
    }
  };
