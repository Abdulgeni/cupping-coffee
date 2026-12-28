import { type DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AgreementController } from './agreement/agreement.controller.js';
import { AgreementService } from './agreement/agreement.service.js';
import type { Auth } from './auth/auth.js';
import { SessionGuard } from './auth/guard.js';
import type { Db } from './db/client.js';
import { FormsController } from './forms/forms.controller.js';
import { FormsService } from './forms/forms.service.js';
import { HealthController } from './health.controller.js';
import { HomeController } from './home/home.controller.js';
import { HomeService } from './home/home.service.js';
import { LoginOptionsController } from './login-options.controller.js';
import { DecisionsService } from './lots/decisions.service.js';
import { EcxService } from './lots/ecx.service.js';
import { GradingsService } from './lots/gradings.service.js';
import { LotsController } from './lots/lots.controller.js';
import { LotsService } from './lots/lots.service.js';
import { RoastsService } from './lots/roasts.service.js';
import { MembersController } from './members/members.controller.js';
import { MembersService } from './members/members.service.js';
import { ProtocolsController } from './protocols.controller.js';
import { LabelsController } from './reports/labels.controller.js';
import { ReportService } from './reports/report.service.js';
import { ReportsController } from './reports/reports.controller.js';
import { SharedReportController, SharesController } from './reports/shares.controller.js';
import { SharesService } from './reports/shares.service.js';
import { SheetsController } from './reports/sheets.controller.js';
import { ScoresController } from './scores.controller.js';
import { ClockController } from './sessions/clock.controller.js';
import { ClockService } from './sessions/clock.service.js';
import { CorrectionsController } from './sessions/corrections.controller.js';
import { CorrectionsService } from './sessions/corrections.service.js';
import { GuestEntryController, GuestsController } from './sessions/guests.controller.js';
import { GuestsService } from './sessions/guests.service.js';
import { SessionsController } from './sessions/sessions.controller.js';
import { SessionsService } from './sessions/sessions.service.js';
import { AUTH, DB, SHARE_CVA, WEB_URL } from './tokens.js';

export type AppParts = {
  db: Db;
  auth: Auth;
  /** The address that people open, for the links in printed codes. */
  webUrl: string;
  /** True once the SCA agreed that CVA scores may be shown to buyers. */
  shareCva?: boolean;
};

@Module({})
export class AppModule {
  static with({ db, auth, webUrl, shareCva = false }: AppParts): DynamicModule {
    return {
      module: AppModule,
      controllers: [
        AgreementController,
        ClockController,
        CorrectionsController,
        FormsController,
        GuestEntryController,
        GuestsController,
        HealthController,
        HomeController,
        LabelsController,
        LoginOptionsController,
        LotsController,
        MembersController,
        ProtocolsController,
        ReportsController,
        ScoresController,
        SessionsController,
        SharedReportController,
        SharesController,
        SheetsController,
      ],
      providers: [
        { provide: DB, useValue: db },
        { provide: AUTH, useValue: auth },
        { provide: WEB_URL, useValue: webUrl },
        { provide: SHARE_CVA, useValue: shareCva },
        { provide: APP_GUARD, useClass: SessionGuard },
        AgreementService,
        ClockService,
        CorrectionsService,
        DecisionsService,
        EcxService,
        FormsService,
        GradingsService,
        GuestsService,
        HomeService,
        LotsService,
        RoastsService,
        MembersService,
        ReportService,
        SessionsService,
        SharesService,
      ],
    };
  }
}
