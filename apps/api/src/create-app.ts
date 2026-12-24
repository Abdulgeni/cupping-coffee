import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { toNodeHandler } from 'better-auth/node';
import { AppModule, type AppParts } from './app.module.js';

export async function createApp(parts: AppParts, options: { quiet?: boolean } = {}) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.with(parts), {
    bodyParser: false,
    ...(options.quiet ? { logger: false } : {}),
  });
  app.disable('x-powered-by');
  // Better Auth reads the request itself, so it comes before the JSON parser.
  app.use('/api/auth', toNodeHandler(parts.auth));
  app.useBodyParser('json', { limit: '64kb' });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();
  return app;
}
