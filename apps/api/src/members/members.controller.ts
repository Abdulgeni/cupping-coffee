import {
  type AcceptInvite,
  AcceptInviteSchema,
  type InviteToken,
  InviteTokenSchema,
  type Member,
  type NewInvite,
  NewInviteSchema,
  type PageQuery,
  PageQuerySchema,
} from '@addis/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentMember, Public, Roles } from '../auth/guard.js';
import { MembersService } from './members.service.js';

@Controller('v1')
export class MembersController {
  constructor(@Inject(MembersService) private readonly members: MembersService) {}

  @Get('me')
  me(@CurrentMember() member: Member) {
    return member;
  }

  @Get('members')
  @Roles('admin', 'judge')
  list(@Query({ schema: PageQuerySchema }) query: PageQuery) {
    return this.members.listMembers(query);
  }

  @Get('invites')
  @Roles('admin')
  invites(@Query({ schema: PageQuerySchema }) query: PageQuery) {
    return this.members.listInvites(query);
  }

  @Post('invites')
  @Roles('admin')
  invite(@Body({ schema: NewInviteSchema }) body: NewInvite, @CurrentMember() member: Member) {
    return this.members.createInvite(body, member);
  }

  @Delete('invites/:id')
  @Roles('admin')
  @HttpCode(204)
  cancel(@Param('id') id: string) {
    return this.members.cancelInvite(id);
  }

  @Post('invites/find')
  @Public()
  @HttpCode(200)
  find(@Body({ schema: InviteTokenSchema }) { token }: InviteToken) {
    return this.members.findInvite(token);
  }

  @Post('invites/accept')
  @Public()
  accept(@Body({ schema: AcceptInviteSchema }) body: AcceptInvite) {
    return this.members.acceptInvite(body);
  }
}
