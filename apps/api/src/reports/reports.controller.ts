import type { Member } from '@addis/contracts';
import { Controller, Get, Inject, Param, Res, type StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentMember } from '../auth/guard.js';
import { coffeeReport } from './coffee-report.js';
import { ReportService } from './report.service.js';
import { sendPdf } from './send-pdf.js';

@Controller('v1/sessions/:id/coffees/:coffeeId/report')
export class ReportsController {
  constructor(@Inject(ReportService) private readonly reports: ReportService) {}

  @Get()
  async report(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('coffeeId') coffeeId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const input = await this.reports.of(id, coffeeId, member);
    // Inside the team, so with its scores.
    const pdf = await coffeeReport({ ...input, withScores: true });
    return sendPdf(response, pdf, `${input.coffee.identity.name} cupping report`);
  }
}
