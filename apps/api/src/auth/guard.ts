import { type Member, MemberSchema, type Role } from '@addis/contracts';
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request } from 'express';
import { AUTH } from '../tokens.js';
import type { Auth } from './auth.js';

type SignedInRequest = Request & { member?: Member };

const PUBLIC = 'public';
const ROLES = 'roles';

/** Opens a route to people who are not signed in. Every other route is closed. */
export const Public = () => SetMetadata(PUBLIC, true);
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const CurrentMember = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<SignedInRequest>().member,
);

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<SignedInRequest>();
    const found = await this.auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!found || found.user.leftAt) throw new UnauthorizedException('Sign in first');

    const member = MemberSchema.parse(found.user);
    request.member = member;
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, targets);
    if (roles && !roles.includes(member.role)) {
      throw new ForbiddenException('Your role does not allow this');
    }
    return true;
  }
}
