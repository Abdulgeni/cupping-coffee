import {
  type GuestEntry,
  GuestEntrySchema,
  type GuestTable,
  type Member,
  type NewGuest,
  NewGuestSchema,
} from '@addis/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentMember, Guests, guestCookie, Public } from '../auth/guard.js';
import { WEB_URL } from '../tokens.js';
import { GuestsService } from './guests.service.js';

/** The host makes the links. */
@Controller('v1/sessions/:id/guests')
export class GuestsController {
  constructor(@Inject(GuestsService) private readonly guests: GuestsService) {}

  @Post()
  add(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Body({ schema: NewGuestSchema }) body: NewGuest,
  ) {
    return this.guests.add(id, member, body);
  }

  @Post(':guestId/link')
  @HttpCode(200)
  renew(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('guestId') guestId: string,
  ) {
    return this.guests.renew(id, guestId, member);
  }

  @Delete(':guestId')
  @HttpCode(204)
  remove(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('guestId') guestId: string,
  ) {
    return this.guests.remove(id, guestId, member);
  }
}

/** The guest opens the link. The secret becomes a cookie that scripts cannot read. */
@Controller('v1/guest')
export class GuestEntryController {
  constructor(
    @Inject(GuestsService) private readonly guests: GuestsService,
    @Inject(WEB_URL) private readonly webUrl: string,
  ) {}

  @Post()
  @Public()
  @HttpCode(200)
  async enter(
    @Body({ schema: GuestEntrySchema }) { token }: GuestEntry,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GuestTable> {
    const table = await this.guests.enter(token);
    response.cookie(guestCookie(this.webUrl), token, {
      httpOnly: true,
      secure: this.webUrl.startsWith('https:'),
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60_000,
    });
    return table;
  }

  /** The table of the guest who asks. Team members have none. */
  @Get()
  @Guests()
  async table(@CurrentMember() member: Member): Promise<GuestTable> {
    const sessionId = member.isGuest ? await this.guests.tableOf(member.id) : null;
    if (!sessionId) throw new NotFoundException('Only a guest has a table here');
    return { sessionId };
  }

  @Delete()
  @Public()
  @HttpCode(204)
  leave(@Res({ passthrough: true }) response: Response) {
    response.clearCookie(guestCookie(this.webUrl), {
      httpOnly: true,
      secure: this.webUrl.startsWith('https:'),
      sameSite: 'lax',
      path: '/',
    });
  }
}
