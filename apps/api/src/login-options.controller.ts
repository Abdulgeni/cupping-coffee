import type { LoginOptions } from '@addis/contracts';
import { Controller, Get, Inject } from '@nestjs/common';
import type { Auth } from './auth/auth.js';
import { Public } from './auth/guard.js';
import { AUTH } from './tokens.js';

@Controller('v1/login-options')
export class LoginOptionsController {
  constructor(@Inject(AUTH) private readonly auth: Auth) {}

  @Get()
  @Public()
  options(): LoginOptions {
    return { google: 'google' in (this.auth.options.socialProviders ?? {}) };
  }
}
