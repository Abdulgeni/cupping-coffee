import {
  findProtocol,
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
  NotFoundException,
  Post,
  UnprocessableEntityException,
} from '@nestjs/common';

@Controller('v1/scores')
export class ScoresController {
  /** The server's score is the final one. Apps only show a preview. */
  @Post()
  @HttpCode(200)
  score(@Body({ schema: SheetSchema }) sheet: Sheet): Score {
    const protocol = findProtocol(sheet.protocolId, sheet.protocolVersion);
    if (!protocol) throw new NotFoundException('This form does not exist');
    try {
      return scoreSheet(protocol, sheet);
    } catch (error) {
      if (error instanceof InvalidSheetError) throw new UnprocessableEntityException(error.message);
      throw error;
    }
  }
}
