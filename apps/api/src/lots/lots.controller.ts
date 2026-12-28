import {
  type CompareQuery,
  CompareQuerySchema,
  type LotFields,
  LotFieldsSchema,
  type LotQuery,
  LotQuerySchema,
  type LotState,
  LotStateSchema,
  type Member,
  type NewDecision,
  NewDecisionSchema,
  type NewEcx,
  NewEcxSchema,
  type NewGrading,
  NewGradingSchema,
  type NewLot,
  NewLotSchema,
  type SaveRoast,
  SaveRoastSchema,
} from '@addis/contracts';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentMember, Roles } from '../auth/guard.js';
import { EcxService } from './ecx.service.js';
import { GradingsService } from './gradings.service.js';
import { LotsService } from './lots.service.js';
import { RoastsService } from './roasts.service.js';

const RoastIdSchema = z.uuid();

@Controller('v1/lots')
@Roles('admin', 'judge')
export class LotsController {
  constructor(
    @Inject(LotsService) private readonly lots: LotsService,
    @Inject(GradingsService) private readonly gradings: GradingsService,
    @Inject(EcxService) private readonly ecx: EcxService,
    @Inject(RoastsService) private readonly roasts: RoastsService,
  ) {}

  @Get()
  list(@Query({ schema: LotQuerySchema }) query: LotQuery) {
    return this.lots.list(query);
  }

  @Post()
  create(@Body({ schema: NewLotSchema }) body: NewLot, @CurrentMember() member: Member) {
    return this.lots.create(body, member);
  }

  @Get('compare')
  compare(@Query({ schema: CompareQuerySchema }) { ids }: CompareQuery) {
    return this.lots.compare(ids);
  }

  @Get(':id')
  detail(@Param('id') id: string, @CurrentMember() member: Member) {
    return this.lots.detail(id, member);
  }

  @Post(':id/gradings')
  grade(
    @Param('id') id: string,
    @Body({ schema: NewGradingSchema }) body: NewGrading,
    @CurrentMember() member: Member,
  ) {
    return this.gradings.add(id, body, member);
  }

  @Post(':id/ecx')
  gradeEcx(
    @Param('id') id: string,
    @Body({ schema: NewEcxSchema }) body: NewEcx,
    @CurrentMember() member: Member,
  ) {
    return this.ecx.add(id, body, member);
  }

  /** Judges find the facts, and an admin decides. */
  @Post(':id/decisions')
  @Roles('admin')
  decide(
    @Param('id') id: string,
    @Body({ schema: NewDecisionSchema }) body: NewDecision,
    @CurrentMember() member: Member,
  ) {
    return this.lots.decide(id, body, member);
  }

  @Put(':id/roasts/:roastId')
  @HttpCode(204)
  roast(
    @Param('id') id: string,
    @Param('roastId', { schema: RoastIdSchema }) roastId: string,
    @Body({ schema: SaveRoastSchema }) body: SaveRoast,
    @CurrentMember() member: Member,
  ) {
    return this.roasts.save(id, roastId, body, member);
  }

  @Put(':id')
  @HttpCode(204)
  change(@Param('id') id: string, @Body({ schema: LotFieldsSchema }) body: LotFields) {
    return this.lots.update(id, body);
  }

  @Patch(':id')
  @HttpCode(204)
  move(@Param('id') id: string, @Body({ schema: LotStateSchema }) { isAway }: LotState) {
    return this.lots.update(id, { awayAt: isAway ? new Date() : null });
  }
}
