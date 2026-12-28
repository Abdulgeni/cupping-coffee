import { altitudeName, gradeName, harvestName, type Member } from '@addis/contracts';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { GradingsService } from '../lots/gradings.service.js';
import { LotsService } from '../lots/lots.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import type { ReportInput } from './coffee-report.js';

/** Gathers what a report says about one coffee, as far as this person may see it. */
@Injectable()
export class ReportService {
  constructor(
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(LotsService) private readonly lots: LotsService,
    @Inject(GradingsService) private readonly gradings: GradingsService,
  ) {}

  async of(
    sessionId: string,
    coffeeId: string,
    viewer: Member,
  ): Promise<Omit<ReportInput, 'withScores'>> {
    const {
      protocol,
      recipe,
      revealedAt,
      kind,
      coffees: table,
    } = await this.sessions.detail(sessionId, viewer);
    const { coffees, cuppers } = await this.sessions.results(sessionId, viewer);
    const coffee = coffees.find((c) => c.id === coffeeId);
    if (!coffee || !revealedAt) throw new NotFoundException('This coffee does not exist');
    const { average, scores } = coffee;
    if (average === null) throw new ConflictException('Nobody scored this coffee');
    const blind = cuppers.filter((cupper) => cupper.isBlind).map((cupper) => cupper.id);
    const { lotId } = coffee.identity;
    const [grading] = lotId ? await this.gradings.of(lotId) : [];
    const onTable = table.find((c) => c.id === coffeeId);
    return {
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
    };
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
