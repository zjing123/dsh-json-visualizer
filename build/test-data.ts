import { analyzeDocument } from '../src/client/data/formats';
const t = (k: string) => k;
const cases: [string, 'json'|'yaml', string][] = [
  ['order', 'json', '{"id":1,"name":"Ada","tags":["a","b"],"big":12345678901234567890,"nested":{"ok":true}}'],
  ['order-jsonc', 'json', '// comment\n{"a":1,}\n'],
  ['order-yaml', 'yaml', 'name: Ada\nitems:\n  - id: 1\n    value: 12345678901234567890\n  - id: 2\n'],
  ['bad-json', 'json', '{"a": }'],
  ['bad-yaml', 'yaml', 'a: [1, 2'],
];
for (const [name, format, text] of cases) {
  const result = analyzeDocument(text, format as any, t);
  console.log(name, result.kind, result.kind === 'valid' ? { mode: result.mode, nodes: result.nodes, json: result.json, warnings: result.warnings, inspected: result.inspect(['name']) } : { message: result.message, offset: result.offset });
}
