import { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';

export function sendPdf(response: Response, pdf: Buffer, title: string): StreamableFile {
  // Signs that a file name cannot have, such as the slash in "Lot 1/2".
  response.attachment(`${title.replace(/[/\\:*?"<>|]+/g, '-')}.pdf`);
  return new StreamableFile(pdf, { type: 'application/pdf' });
}
