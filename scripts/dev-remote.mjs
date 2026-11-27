// Dev-PC launcher: opens the SSH tunnel to the server's MySQL, then runs
// `next dev` on port 3100 against it. Usage: `npm run dev:remote`.
// On the server itself MySQL is local: use `npm run dev` / `npm start` there.
import { spawn } from 'node:child_process';
import { openTunnel } from './db-tunnel.mjs';

process.loadEnvFile(new URL('../.env', import.meta.url));

try {
  await openTunnel();
} catch (e) {
  console.error('[dev:remote]', e.message);
  process.exit(1);
}

const next = spawn('npx', ['next', 'dev', '-p', '3100'], { stdio: 'inherit', shell: true });
next.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => next.kill(sig));
