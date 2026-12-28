import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
if (!existsSync('.open-next/worker.js')) execSync('npm run build', { stdio: 'inherit' });
