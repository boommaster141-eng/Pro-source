// Cloudflare Workers Builds only (it sets WORKERS_CI). With no build command configured, `wrangler deploy`
// hands over to `opennextjs-cloudflare deploy`, which needs an existing build, so build during install.
import { execSync } from 'node:child_process';
if (process.env.WORKERS_CI) execSync('npm run build', { stdio: 'inherit' });
