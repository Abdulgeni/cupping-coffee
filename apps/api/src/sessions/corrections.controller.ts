import { type AskCorrection, AskCorrectionSchema, type Member } from '@addis/contracts';
import { Body, Controller, Delete, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { CurrentMember, Guests } from '../auth/guard.js';
import { CorrectionsService } from './corrections.service.js';

@Controller('v1/sessions/:id')
export class CorrectionsController {
  constructor(@Inject(CorrectionsService) private readonly corrections: CorrectionsService) {}

  @Guests()
  @Post('sheets/:coffeeId/correction')
  @HttpCode(204)
  ask(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('coffeeId') coffeeId: string,
    @Body({ schema: AskCorrectionSchema }) { reason }: AskCorrection,
  ) {
    return this.corrections.ask(id, coffeeId, member, reason);
  }

  @Guests()
  @Delete('sheets/:coffeeId/correction')
  @HttpCode(204)
  takeBack(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('coffeeId') coffeeId: string,
  ) {
    return this.corrections.takeBack(id, coffeeId, member);
  }

  @Post('corrections/:correctionId/open')
  @HttpCode(204)
  open(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('correctionId') correctionId: string,
  ) {
    return this.corrections.open(id, correctionId, member);
  }
}
