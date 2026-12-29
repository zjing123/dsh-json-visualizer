import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const buildRoot = import.meta.dirname;
const pluginRoot = resolve(buildRoot, '..');

const targets = [
  {
    format: 'json',
    entry: resolve(pluginRoot, 'src/client/entries/json.ts'),
    outfile: resolve(pluginRoot, 'components/json/client.js'),
    moduleId: 'dsh-json-visualizer',
    workerPath: '/dsh-json-visualizer/elk-worker.js',
  },
  {
    format: 'yaml',
    entry: resolve(pluginRoot, 'src/client/entries/yaml.ts'),
    outfile: resolve(pluginRoot, 'components/yaml/client.js'),
    moduleId: 'dsh-yaml-visualizer',
    workerPath: '/dsh-yaml-visualizer/elk-worker.js',
  },
];

function replaceOnce(code, before, after, label) {
  if (code.split(before).length !== 2) {
    throw new Error(`Review ${label} adaptation before upgrading: ${before}`);
  }
  return code.replace(before, after);
}

function graphCorrections(workerPath) {
  return {
    name: 'graph-corrections',
    setup(build) {
      build.onLoad({ filter: /node_modules[\\/]reaflow[\\/]dist[\\/]index\.js$/ }, async (args) => {
        let code = await readFile(args.path, 'utf8');
        const embeddedWorker = /const workerUrl = new URL\("data:application\/javascript;base64,[^"]+", self\.location\)\.href;/g;
        if ([...code.matchAll(embeddedWorker)].length !== 1) {
          throw new Error('Review Reaflow worker adaptation before upgrading.');
        }
        code = code.replace(embeddedWorker, `const workerUrl = new URL(${JSON.stringify(workerPath)}, self.location).href;`);
        code = code.replace(
          'const isBrowser = typeof window !== "undefined" && typeof Worker !== "undefined";',
          'const isBrowser = true;',
        );
        const nodeBranch = /  if \(!isBrowser\) \{[\s\S]*?\n  \} else \{\n/;
        if (!nodeBranch.test(code)) {
          throw new Error('Review Reaflow ELK node-branch adaptation before upgrading.');
        }
        code = code.replace(nodeBranch, '  {\n');
        code = code.replace('const isBrowser = true;\n', '');
        return { contents: code, loader: 'js' };
      });

      build.onLoad({ filter: /node_modules[\\/]jsoncrack-react[\\/]dist[\\/]index\.js$/ }, async (args) => {
        let code = await readFile(args.path, 'utf8');
        for (const [before, after, label] of [
          ['path: []', 'path: m(e)', 'nested array path'],
          ['e.parent?.type === "array" && e.type === "object" && e.children?.length === 0', 'e.type === "object" && e.children?.length === 0', 'empty object'],
          [
            'let t = [], n = h(e, t);',
            'let t = [], n = h(e, t); if (n) { const pending = [n]; while (pending.length) { const node = pending.pop(); if (node.type === "number") node.value = e.slice(node.offset, node.offset + node.length); if (node.children) pending.push(...node.children); } }',
            'numeric source spelling',
          ],
          ['n = JSON.parse(e);', 'n = parseJsoncForCollapse(e, [], { allowTrailingComma: true });', 'collapse parse'],
          ['e = JSON.parse(V);', 'e = parseJsoncForCollapse(V, [], { allowTrailingComma: true });', 'root parse'],
          ['type: typeof t.value', 'type: t.type === "number" ? "number" : typeof t.value', 'numeric type'],
          ['type: typeof s', 'type: o.type === "number" ? "number" : typeof s', 'numeric type'],
          ['}, [V, h]), a(() => {', '}, [V, h, n]), a(() => {', 'layout dependency'],
        ]) {
          code = replaceOnce(code, before, after, label);
        }
        return {
          contents: 'import { parse as parseJsoncForCollapse } from "jsonc-parser";\n' + code,
          loader: 'js',
        };
      });
    },
  };
}

const inputs = {};
for (const target of targets) {
  const result = await build({
    entryPoints: [target.entry],
    outfile: target.outfile,
    bundle: true,
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    metafile: true,
    jsx: 'automatic',
    minify: true,
    legalComments: 'none',
    loader: { '.css': 'text' },
    external: ['react', 'react-dom', 'react/jsx-runtime', 'react-dom/client'],
    nodePaths: [resolve(buildRoot, 'node_modules')],
    plugins: [graphCorrections(target.workerPath)],
    banner: {
      js: `window.__ModuleLoader__.load({
  id: ${JSON.stringify(target.moduleId)},
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;`,
    },
    footer: {
      js: `    return module.exports;
  }
});`,
    },
  });
  Object.assign(inputs, result.metafile.inputs);
  console.log(`Built ${target.outfile}`);
}

await writeFile(resolve(buildRoot, 'meta.json'), JSON.stringify({ inputs }, null, 2));
