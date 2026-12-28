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
import { GuestsService } from '../sessions/guests.service.js';
import { AUTH, WEB_URL } from '../tokens.js';
import type { Auth } from './auth.js';

type SignedInRequest = Request & { member?: Member };

const PUBLIC = 'public';
const ROLES = 'roles';
const GUESTS = 'guests';

/**
 * The cookie of a guest link. Over https it gets the __Host- prefix, so no other site and no
 * other path can set it.
 */
export const guestCookie = (webUrl: string) =>
  webUrl.startsWith('https:') ? '__Host-addis-guest' : 'addis-guest';

function cookieOf(request: Request, name: string): string | undefined {
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return undefined;
}

/** Opens a route to people who are not signed in. Every other route is closed. */
export const Public = () => SetMetadata(PUBLIC, true);
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
/** Opens a route to guests too. They only reach the one table of their link. */
export const Guests = () => SetMetadata(GUESTS, true);

export const CurrentMember = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<SignedInRequest>().member,
);

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(GuestsService) private readonly guests: GuestsService,
    @Inject(WEB_URL) private readonly webUrl: string,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<SignedInRequest>();
    const found = await this.auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!found || found.user.leftAt) {
      if (this.reflector.getAllAndOverride<boolean>(GUESTS, targets)) {
        const guest = await this.guests.find(cookieOf(request, guestCookie(this.webUrl)));
        if (guest) {
          const { sessionId: _, ...member } = guest;
          request.member = member;
          return true;
        }
      }
      throw new UnauthorizedException('Sign in first');
    }

    const member = MemberSchema.parse(found.user);
    request.member = member;
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, targets);
    if (roles && !roles.includes(member.role)) {
      throw new ForbiddenException('Your role does not allow this');
    }
    return true;
  }
}
