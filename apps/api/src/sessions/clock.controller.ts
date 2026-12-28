import { type Member, type Pour, PourSchema } from '@addis/contracts';
import { Body, Controller, Delete, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { CurrentMember, Guests } from '../auth/guard.js';
import { ClockService } from './clock.service.js';

@Controller('v1/sessions/:id/coffees/:coffeeId/pour')
export class ClockController {
  constructor(@Inject(ClockService) private readonly clock: ClockService) {}

  @Guests()
  @Post()
  @HttpCode(200)
  async pour(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('coffeeId') coffeeId: string,
    @Body({ schema: PourSchema }) { ago }: Pour,
  ) {
    const pouredAt = await this.clock.pour(id, coffeeId, member, ago);
    return { pouredAt: pouredAt.toISOString() };
  }

  @Guests()
  @Delete()
  @HttpCode(204)
  undo(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('coffeeId') coffeeId: string,
  ) {
    return this.clock.undo(id, coffeeId, member);
  }
}
