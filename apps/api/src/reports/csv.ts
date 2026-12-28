import { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { fileName } from './send-pdf.js';

export type Cell = string | number | null;

/**
 * A text that starts like a formula would run in Excel when somebody opens the file, so it
 * gets a sign in front that makes it a plain text again.
 */
function cell(value: Cell): string {
  if (value === null) return '';
  if (typeof value === 'number') return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The mark at the start tells Excel that the letters are UTF-8. */
export const csv = (rows: Cell[][]): string =>
  `\uFEFF${rows.map((row) => `${row.map(cell).join(',')}\r\n`).join('')}`;

export function sendCsv(response: Response, rows: Cell[][], title: string): StreamableFile {
  response.attachment(fileName(title, 'csv'));
  return new StreamableFile(Buffer.from(csv(rows)), { type: 'text/csv; charset=utf-8' });
}
