// Windows shells may report a lowercase drive letter, which makes Vitest load itself twice and fail.
// Starting it from the canonical path avoids that. Arguments are passed through.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
const root = realpathSync.native(process.cwd());
const result = spawnSync(process.execPath, [join(root, 'node_modules/vitest/vitest.mjs'), 'run', '--maxConcurrency=3', ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
process.exit(result.status ?? 1);
