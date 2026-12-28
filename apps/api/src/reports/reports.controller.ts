import { altitudeName, gradeName, harvestName, type Member } from '@addis/contracts';
import {
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Res,
  type StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentMember } from '../auth/guard.js';
import { GradingsService } from '../lots/gradings.service.js';
import { LotsService } from '../lots/lots.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { coffeeReport } from './coffee-report.js';
import { sendPdf } from './send-pdf.js';

@Controller('v1/sessions/:id/coffees/:coffeeId/report')
export class ReportsController {
  constructor(
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(LotsService) private readonly lots: LotsService,
    @Inject(GradingsService) private readonly gradings: GradingsService,
  ) {}

  @Get()
  async report(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('coffeeId') coffeeId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const {
      protocol,
      recipe,
      revealedAt,
      kind,
      coffees: table,
    } = await this.sessions.detail(id, member);
    const { coffees, cuppers } = await this.sessions.results(id, member);
    const coffee = coffees.find((c) => c.id === coffeeId);
    if (!coffee || !revealedAt) throw new NotFoundException('This coffee does not exist');
    const { average, scores } = coffee;
    if (average === null) throw new ConflictException('Nobody scored this coffee');
    const blind = cuppers.filter((cupper) => cupper.isBlind).map((cupper) => cupper.id);
    const { lotId } = coffee.identity;
    const [grading] = lotId ? await this.gradings.of(lotId) : [];
    const onTable = table.find((c) => c.id === coffeeId);
    const pdf = await coffeeReport({
      coffee: { ...coffee, average },
      facts: await this.factsOf(lotId),
      cuppers: scores.filter((score) => blind.includes(score.cupperId)).length,
      protocol,
      recipe,
      kind,
      ...(grading ? { grading } : {}),
      sample: onTable?.roast ?? null,
      pouredAt: onTable?.pouredAt ? new Date(onTable.pouredAt) : null,
      revealedAt: new Date(revealedAt),
    });
    return sendPdf(response, pdf, `${coffee.identity.name} cupping report`);
  }

  /** What a buyer may know about the lot. The stock and the remarks stay in the lab. */
  private async factsOf(lotId: string | null): Promise<string[]> {
    if (!lotId) return [];
    const { station, altitudeFrom, altitudeTo, variety, harvest, grade } =
      await this.lots.find(lotId);
    return [
      station,
      altitudeFrom === null ? '' : altitudeName(altitudeFrom, altitudeTo),
      variety,
      harvest === null ? '' : `${harvestName(harvest)} harvest`,
      grade === null ? '' : gradeName(grade),
    ].filter(Boolean);
  }
}
