import type { Member } from '@addis/contracts';
import { Controller, Get, Inject } from '@nestjs/common';
import { CurrentMember } from '../auth/guard.js';
import { HomeService } from './home.service.js';

@Controller('v1/home')
export class HomeController {
  constructor(@Inject(HomeService) private readonly home: HomeService) {}

  @Get()
  show(@CurrentMember() member: Member) {
    return this.home.of(member);
  }
}
