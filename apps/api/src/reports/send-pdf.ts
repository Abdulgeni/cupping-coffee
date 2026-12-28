import { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';

/** Without the signs that a file name cannot have, such as the slash in "Lot 1/2". */
export const fileName = (title: string, kind: string) =>
  `${title.replace(/[/\\:*?"<>|]+/g, '-')}.${kind}`;

export function sendPdf(response: Response, pdf: Buffer, title: string): StreamableFile {
  response.attachment(fileName(title, 'pdf'));
  return new StreamableFile(pdf, { type: 'application/pdf' });
}
