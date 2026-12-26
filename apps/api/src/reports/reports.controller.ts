import { altitudeName, gradeName, harvestName, type Member } from '@addis/contracts';
import {
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentMember } from '../auth/guard.js';
import { LotsService } from '../lots/lots.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { coffeeReport } from './coffee-report.js';

@Controller('v1/sessions/:id/coffees/:coffeeId/report')
export class ReportsController {
  constructor(
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(LotsService) private readonly lots: LotsService,
  ) {}

  @Get()
  async report(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('coffeeId') coffeeId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { protocol, revealedAt } = await this.sessions.detail(id, member);
    const { coffees, cuppers } = await this.sessions.results(id, member);
    const coffee = coffees.find((c) => c.id === coffeeId);
    if (!coffee || !revealedAt) throw new NotFoundException('This coffee does not exist');
    const { average, scores } = coffee;
    if (average === null) throw new ConflictException('Nobody scored this coffee blind');
    const blind = cuppers.filter((cupper) => cupper.isBlind).map((cupper) => cupper.id);
    const pdf = await coffeeReport({
      coffee: { ...coffee, average },
      facts: await this.factsOf(coffee.identity.lotId),
      cuppers: scores.filter((score) => blind.includes(score.cupperId)).length,
      protocol,
      revealedAt: new Date(revealedAt),
    });
    // Signs that a file name cannot have, such as the slash in "Lot 1/2".
    const name = coffee.identity.name.replace(/[/\\:*?"<>|]+/g, '-');
    response.attachment(`${name} cupping report.pdf`);
    return new StreamableFile(pdf, { type: 'application/pdf' });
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
