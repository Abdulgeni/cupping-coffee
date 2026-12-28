import {
  InvalidSheetError,
  type Score,
  type Sheet,
  SheetSchema,
  scoreSheet,
} from '@addis/protocols';
import {
  Body,
  Controller,
  HttpCode,
  Inject,
  NotFoundException,
  Post,
  UnprocessableEntityException,
} from '@nestjs/common';
import { FormsService } from './forms/forms.service.js';

@Controller('v1/scores')
export class ScoresController {
  constructor(@Inject(FormsService) private readonly forms: FormsService) {}

  /** The server's score is the final one. Apps only show a preview. */
  @Post()
  @HttpCode(200)
  async score(@Body({ schema: SheetSchema }) sheet: Sheet): Promise<Score> {
    const protocol = (await this.forms.book()).find(sheet.protocolId, sheet.protocolVersion);
    if (!protocol) throw new NotFoundException('This form does not exist');
    try {
      return scoreSheet(protocol, sheet);
    } catch (error) {
      if (error instanceof InvalidSheetError) throw new UnprocessableEntityException(error.message);
      throw error;
    }
  }
}
