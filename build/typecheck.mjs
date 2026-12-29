import { existsSync } from 'node:fs';
import { symlink, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const here = import.meta.dirname;
const link = resolve(here, '../node_modules');
const target = resolve(here, 'node_modules');
let created = false;
try {
  if (!existsSync(link)) {
    await symlink(target, link, 'dir');
    created = true;
  }
  const result = spawnSync(
    process.execPath,
    [resolve(here, 'node_modules/typescript/bin/tsc'), '-p', resolve(here, 'tsconfig.json')],
    { stdio: 'inherit' },
  );
  process.exitCode = result.status ?? 1;
} finally {
  if (created) await rm(link, { recursive: true, force: true });
}
