import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

const buildRoot = import.meta.dirname;
const pluginRoot = resolve(buildRoot, '..');
const meta = JSON.parse(await readFile(join(buildRoot, 'meta.json'), 'utf8'));

const packageRoots = new Map();
for (const input of Object.keys(meta.inputs)) {
  const normalized = input.replaceAll('\\', '/');
  const marker = 'node_modules/';
  const index = normalized.lastIndexOf(marker);
  if (index === -1) continue;
  const after = normalized.slice(index + marker.length).split('/');
  const name = after[0].startsWith('@') ? `${after[0]}/${after[1]}` : after[0];
  if (!name || name.startsWith('.')) continue;
  const nameParts = name.split('/');
  const root = resolve(buildRoot, normalized.slice(0, index + marker.length) + nameParts.join('/'));
  if (!packageRoots.has(name)) packageRoots.set(name, root);
}

const licenseNames = [
  'LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENSE-MIT', 'LICENSE-APACHE',
  'LICENSE-ISC', 'LICENSE.BSD', 'COPYING', 'COPYING.md', 'NOTICE',
];
const entries = [];
await mkdir(join(pluginRoot, 'licenses'), { recursive: true });
for (const [name, root] of [...packageRoots].sort(([a], [b]) => a.localeCompare(b))) {
  let manifest = {};
  try {
    manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  } catch {}
  let licenseFile = null;
  try {
    const files = await readdir(root);
    const lower = new Map(files.map((file) => [file.toLowerCase(), file]));
    for (const candidate of licenseNames) {
      const found = lower.get(candidate.toLowerCase());
      if (found) {
        licenseFile = found;
        break;
      }
    }
  } catch {}
  let text = '';
  if (licenseFile) {
    text = await readFile(join(root, licenseFile), 'utf8');
    const safe = name.replaceAll('@', '').replaceAll('/', '__');
    await writeFile(join(pluginRoot, 'licenses', `${safe}.txt`), text);
  }
  entries.push({
    name,
    version: manifest.version ?? '',
    license: typeof manifest.license === 'string' ? manifest.license : manifest.license?.type ?? '',
    licenseFile,
    text,
  });
}


const lines = [
  '# Third-party notices',
  '',
  'This plugin ports and adapts the JSON/JSONC/YAML data adapters and graph UI ideas from [orca-json-visualizer](https://github.com/faisalmuhammad/orca-json-visualizer) (MIT). The graph itself is rendered by [jsoncrack-react](https://www.npmjs.com/package/jsoncrack-react) (Apache-2.0), which uses [Reaflow](https://www.npmjs.com/package/reaflow) (Apache-2.0) and the [ELK](https://www.npmjs.com/package/elkjs) layout worker (EPL-2.0). JSON/JSONC parsing uses [jsonc-parser](https://www.npmjs.com/package/jsonc-parser) (MIT), and YAML is handled by [yaml](https://www.npmjs.com/package/yaml) (ISC).',
  '',
  'The full license text of each bundled package is in `licenses/`. The adapted Orca integration code retains its original MIT notice in `licenses/orca-json-visualizer.txt`.',
  '',
  '## Bundled packages',
  '',
  '| Package | Version | License |',
  '| --- | --- | --- |',
  ...entries.map((entry) => `| ${entry.name} | ${entry.version} | ${entry.license || 'see license file'} |`),
  '',
  'Packages without a license file in their published directory are listed above with their declared license. The review should confirm those texts before redistribution beyond a local installation.',
  '',
];
await writeFile(join(pluginRoot, 'THIRD_PARTY_NOTICES.md'), lines.join('\n'));
console.log(`Collected ${entries.length} bundled packages; ${entries.filter((entry) => entry.licenseFile).length} license texts copied.`);
