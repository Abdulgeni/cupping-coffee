// Runs the website and the API together, for the Docker container.
// Only the website can be reached from outside.
import { spawn } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';

const env = {
  ...process.env,
  API_HOST: '127.0.0.1',
  API_PORT: '4000',
  // Render tells every service its own address.
  WEB_URL: process.env.WEB_URL || process.env.RENDER_EXTERNAL_URL,
  HOSTNAME: '0.0.0.0',
};
// The website never needs the secrets, so it does not get them.
const {
  DATABASE_URL: _database,
  AUTH_SECRET: _auth,
  GOOGLE_CLIENT_ID: _googleId,
  GOOGLE_CLIENT_SECRET: _googleSecret,
  ...publicEnv
} = env;

const children = [];
let isStopping = false;

function start(name, cwd, file, own) {
  const child = spawn(process.execPath, [file], { cwd, env: own, stdio: 'inherit' });
  const ended = new Promise((resolve) => child.once('exit', resolve));
  ended.then((code) => stop(`${name} stopped (${code})`, 1));
  // The newest goes first when closing, so that the pages which the website is still
  // sending can reach the API.
  children.unshift({ child, ended });
}

async function stop(reason, code) {
  if (isStopping) return;
  isStopping = true;
  console.log(`${reason}. Closing.`);
  for (const { child, ended } of children) {
    child.kill('SIGTERM');
    await Promise.race([ended, setTimeout(10_000)]);
    child.kill('SIGKILL');
  }
  process.exit(code);
}
process.on('SIGTERM', () => stop('Asked to stop', 0));
process.on('SIGINT', () => stop('Asked to stop', 0));

start('The API', 'api', 'dist/main.js', env);
// Nobody can open the website before the API is there to answer it.
while (!isStopping) {
  const answer = await fetch('http://127.0.0.1:4000/health/live').catch(() => null);
  if (answer?.ok) break;
  await setTimeout(250);
}
if (!isStopping) start('The website', 'web/apps/web', 'server.js', publicEnv);
