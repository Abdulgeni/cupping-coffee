// Stops "pnpm dev" with one clear message when the secrets are not set up yet.
import { existsSync, readFileSync } from 'node:fs';

const file = 'apps/api/.env';
const saved = existsSync(file) ? readFileSync(file, 'utf8') : '';
const isSet = (name) => process.env[name] || new RegExp(`^${name}=['"]?[^'"\\s]`, 'm').test(saved);
const missing = ['DATABASE_URL', 'AUTH_SECRET'].filter((name) => !isSet(name));

if (missing.length > 0) {
  console.error(`\nThe settings are not ready. Missing: ${missing.join(', ')}`);
  console.error('Run this first: bash scripts/setup-env.sh\n');
  process.exit(1);
}
