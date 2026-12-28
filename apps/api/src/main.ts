import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { createAuth } from './auth/auth.js';
import { createApp } from './create-app.js';
import { connect } from './db/client.js';
import { migrateDatabase } from './db/migrate.js';
import { readEnv } from './env.js';

const env = readEnv();
if (env.MIGRATE_ON_START) await migrateDatabase(env.DATABASE_URL);
const { db } = connect(env.DATABASE_URL);
const app = await createApp({
  db,
  auth: createAuth(db, env),
  webUrl: env.WEB_URL,
  shareCva: env.CVA_SHARING === 'allowed',
});
await app.listen(env.API_PORT, env.API_HOST);
Logger.log(`API ready on http://${env.API_HOST}:${env.API_PORT}`, 'Main');
