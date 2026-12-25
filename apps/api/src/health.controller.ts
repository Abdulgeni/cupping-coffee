import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Public } from './auth/guard.js';
import type { Db } from './db/client.js';
import { DB } from './tokens.js';

@Controller('health')
export class HealthController {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** The app itself is running. The host asks this often, so it leaves the database asleep. */
  @Get('live')
  @Public()
  live() {
    return { status: 'ok' };
  }

  @Get()
  @Public()
  async check() {
    try {
      await this.db.execute(sql`select 1`);
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException('The database does not answer');
    }
  }
}
