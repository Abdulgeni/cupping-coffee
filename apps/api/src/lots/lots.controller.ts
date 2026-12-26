import {
  type LotFields,
  LotFieldsSchema,
  type LotQuery,
  LotQuerySchema,
  type LotState,
  LotStateSchema,
  type Member,
  type NewLot,
  NewLotSchema,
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
import { CurrentMember, Roles } from '../auth/guard.js';
import { LotsService } from './lots.service.js';

@Controller('v1/lots')
@Roles('admin', 'judge')
export class LotsController {
  constructor(@Inject(LotsService) private readonly lots: LotsService) {}

  @Get()
  list(@Query({ schema: LotQuerySchema }) query: LotQuery) {
    return this.lots.list(query);
  }

  @Post()
  create(@Body({ schema: NewLotSchema }) body: NewLot, @CurrentMember() member: Member) {
    return this.lots.create(body, member);
  }

  @Get(':id')
  detail(@Param('id') id: string, @CurrentMember() member: Member) {
    return this.lots.detail(id, member);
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
