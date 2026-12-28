import {
  type AcceptInvite,
  AcceptInviteSchema,
  type ChangeRole,
  ChangeRoleSchema,
  type LinkToken,
  LinkTokenSchema,
  type Member,
  type NewInvite,
  NewInviteSchema,
  type NewPassword,
  NewPasswordSchema,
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
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentMember, Guests, Public, Roles } from '../auth/guard.js';
import { MembersService } from './members.service.js';

@Controller('v1')
export class MembersController {
  constructor(@Inject(MembersService) private readonly members: MembersService) {}

  @Guests()
  @Get('me')
  me(@CurrentMember() member: Member) {
    return member;
  }

  @Get('members')
  @Roles('admin', 'judge')
  list(@Query({ schema: PageQuerySchema }) query: PageQuery) {
    return this.members.listMembers(query);
  }

  @Patch('members/:id')
  @Roles('admin')
  @HttpCode(204)
  changeRole(
    @Param('id') id: string,
    @Body({ schema: ChangeRoleSchema }) { role }: ChangeRole,
    @CurrentMember() member: Member,
  ) {
    return this.members.changeRole(id, role, member);
  }

  @Delete('members/:id')
  @Roles('admin')
  @HttpCode(204)
  remove(@Param('id') id: string, @CurrentMember() member: Member) {
    return this.members.removeMember(id, member);
  }

  @Post('members/:id/password-link')
  @Roles('admin')
  passwordLink(@Param('id') id: string, @CurrentMember() member: Member) {
    return this.members.createPasswordLink(id, member);
  }

  @Post('passwords/find')
  @Public()
  @HttpCode(200)
  findPasswordLink(@Body({ schema: LinkTokenSchema }) { token }: LinkToken) {
    return this.members.findPasswordLink(token);
  }

  @Post('passwords')
  @Public()
  @HttpCode(204)
  setPassword(@Body({ schema: NewPasswordSchema }) body: NewPassword) {
    return this.members.setPassword(body);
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
  find(@Body({ schema: LinkTokenSchema }) { token }: LinkToken) {
    return this.members.findInvite(token);
  }

  @Post('invites/accept')
  @Public()
  accept(@Body({ schema: AcceptInviteSchema }) body: AcceptInvite) {
    return this.members.acceptInvite(body);
  }
}
