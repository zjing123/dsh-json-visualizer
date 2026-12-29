import { existsSync, lstatSync, renameSync } from 'node:fs';
import { symlink, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const here = import.meta.dirname;
const pluginModules = resolve(here, '../node_modules');
const buildModules = resolve(here, 'node_modules');
const stash = resolve(here, '../.node_modules-components');
let created = false;
let stashed = false;
try {
  // The plugin root's node_modules links its runtime component packages. Type
  // checking needs the build toolchain's packages and their @types instead, so
  // keep the component links aside while the compiler runs.
  if (existsSync(pluginModules) && !lstatSync(pluginModules).isSymbolicLink()) {
    renameSync(pluginModules, stash);
    stashed = true;
  }
  if (!existsSync(pluginModules)) {
    await symlink(buildModules, pluginModules, 'dir');
    created = true;
  }
  const result = spawnSync(
    process.execPath,
    [resolve(here, 'node_modules/typescript/bin/tsc'), '-p', resolve(here, 'tsconfig.json')],
    { stdio: 'inherit' },
  );
  process.exitCode = result.status ?? 1;
} finally {
  if (created) await rm(pluginModules, { recursive: true, force: true });
  if (stashed) renameSync(stash, pluginModules);
}
