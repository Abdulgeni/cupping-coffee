import { type LabelQuery, LabelQuerySchema, type Member } from '@addis/contracts';
import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Query,
  Res,
  type StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentMember, Roles } from '../auth/guard.js';
import { LotsService } from '../lots/lots.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { WEB_URL } from '../tokens.js';
import { lotLabels, tableCards } from './labels.js';
import { sendPdf } from './send-pdf.js';

/** Things to print. Their codes are links to the website, which the phone app opens too. */
@Controller('v1')
export class LabelsController {
  constructor(
    @Inject(LotsService) private readonly lots: LotsService,
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(WEB_URL) private readonly webUrl: string,
  ) {}

  @Get('lots/:id/labels')
  @Roles('admin', 'judge')
  async labels(
    @Param('id') id: string,
    @Query({ schema: LabelQuerySchema }) { count }: LabelQuery,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const lot = await this.lots.find(id);
    const pdf = await lotLabels(lot, this.link(`/lots/${lot.id}`), count);
    return sendPdf(response, pdf, `${lot.name} labels`);
  }

  @Get('sessions/:id/cards')
  async cards(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const session = await this.sessions.detail(id, member);
    // The helper needs them most, because the helper puts the codes on.
    if (!session.isHost && !session.helper?.isMe)
      throw new NotFoundException('This session does not exist');
    const pdf = await tableCards(session, (coffeeId) =>
      this.link(`/sessions/${session.id}/score?coffee=${coffeeId}`),
    );
    return sendPdf(response, pdf, `${session.name} cards`);
  }

  private link(path: string) {
    return new URL(path, this.webUrl).href;
  }
}
