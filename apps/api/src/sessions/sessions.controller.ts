import {
  type LeaveOut,
  LeaveOutSchema,
  type LockSheet,
  LockSheetSchema,
  type Member,
  type NewSession,
  NewSessionSchema,
  type SaveSheet,
  SaveSheetSchema,
  type SessionChange,
  SessionChangeSchema,
  type SessionQuery,
  SessionQuerySchema,
} from '@addis/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentMember, Guests, Roles } from '../auth/guard.js';
import { SessionsService } from './sessions.service.js';

@Controller('v1/sessions')
export class SessionsController {
  constructor(@Inject(SessionsService) private readonly sessions: SessionsService) {}

  @Get()
  list(
    @CurrentMember() member: Member,
    @Query({ schema: SessionQuerySchema }) query: SessionQuery,
  ) {
    return this.sessions.list(member, query);
  }

  @Post()
  @Roles('admin', 'judge')
  create(@CurrentMember() member: Member, @Body({ schema: NewSessionSchema }) body: NewSession) {
    return this.sessions.create(body, member);
  }

  @Guests()
  @Get(':id')
  detail(@CurrentMember() member: Member, @Param('id') id: string) {
    return this.sessions.detail(id, member);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentMember() member: Member, @Param('id') id: string) {
    return this.sessions.remove(id, member);
  }

  @Patch(':id')
  @HttpCode(204)
  change(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Body({ schema: SessionChangeSchema }) body: SessionChange,
  ) {
    return this.sessions.change(id, member, body);
  }

  @Post(':id/swapped')
  @HttpCode(204)
  swapped(@CurrentMember() member: Member, @Param('id') id: string) {
    return this.sessions.swapped(id, member);
  }

  @Post(':id/cuppers/:cupperId/left-out')
  @HttpCode(204)
  leaveOut(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('cupperId') cupperId: string,
    @Body({ schema: LeaveOutSchema }) { reason }: LeaveOut,
  ) {
    return this.sessions.leaveOut(id, cupperId, member, reason);
  }

  @Delete(':id/cuppers/:cupperId/left-out')
  @HttpCode(204)
  countAgain(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('cupperId') cupperId: string,
  ) {
    return this.sessions.leaveOut(id, cupperId, member, null);
  }

  @Guests()
  @Get(':id/results')
  results(@CurrentMember() member: Member, @Param('id') id: string) {
    return this.sessions.results(id, member);
  }

  @Post(':id/reveal')
  @HttpCode(204)
  reveal(@CurrentMember() member: Member, @Param('id') id: string) {
    return this.sessions.reveal(id, member);
  }

  @Guests()
  @Put(':id/sheets/:coffeeId')
  save(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('coffeeId') coffeeId: string,
    @Body({ schema: SaveSheetSchema }) body: SaveSheet,
  ) {
    return this.sessions.save(id, coffeeId, member, body);
  }

  @Guests()
  @Post(':id/sheets/:coffeeId/lock')
  @HttpCode(200)
  lock(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('coffeeId') coffeeId: string,
    @Body({ schema: LockSheetSchema }) { revision }: LockSheet,
  ) {
    return this.sessions.lock(id, coffeeId, member, revision);
  }
}
