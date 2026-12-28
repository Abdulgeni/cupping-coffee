import { type Member, type ShareEntry, ShareEntrySchema } from '@addis/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Res,
  type StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentMember, Public, Roles } from '../auth/guard.js';
import { sendPdf } from './send-pdf.js';
import { SharesService } from './shares.service.js';

/** Judges and admins decide what goes to a buyer. */
@Controller('v1/sessions/:id/coffees/:coffeeId/share')
@Roles('admin', 'judge')
export class SharesController {
  constructor(@Inject(SharesService) private readonly shares: SharesService) {}

  @Get()
  state(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('coffeeId') coffeeId: string,
  ) {
    return this.shares.state(id, coffeeId, member);
  }

  @Post()
  @HttpCode(200)
  make(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('coffeeId') coffeeId: string,
  ) {
    return this.shares.make(id, coffeeId, member);
  }

  @Delete()
  @HttpCode(204)
  remove(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Param('coffeeId') coffeeId: string,
  ) {
    return this.shares.remove(id, coffeeId, member);
  }
}

/** What a buyer opens. The secret is in the body, so no log holds it. */
@Controller('v1/shared-report')
export class SharedReportController {
  constructor(@Inject(SharesService) private readonly shares: SharesService) {}

  @Post()
  @Public()
  @HttpCode(200)
  @Header('cache-control', 'no-store')
  view(@Body({ schema: ShareEntrySchema }) { token }: ShareEntry) {
    return this.shares.view(token);
  }

  @Post('pdf')
  @Public()
  @HttpCode(200)
  @Header('cache-control', 'no-store')
  async pdf(
    @Body({ schema: ShareEntrySchema }) { token }: ShareEntry,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { pdf, name } = await this.shares.pdf(token);
    return sendPdf(response, pdf, `${name} cupping report`);
  }
}
