import type { Member } from '@addis/contracts';
import { Controller, Get, Inject } from '@nestjs/common';
import { CurrentMember } from '../auth/guard.js';
import { AgreementService } from './agreement.service.js';

@Controller('v1/agreement')
export class AgreementController {
  constructor(@Inject(AgreementService) private readonly agreement: AgreementService) {}

  @Get()
  of(@CurrentMember() member: Member) {
    return this.agreement.of(member);
  }
}
