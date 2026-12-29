import {
  createScanner, SyntaxKind, parseTree, findNodeAtLocation, printParseErrorCode,
  type Node, type ParseError, type JSONPath,
} from 'jsonc-parser';

export type LanguageMode = 'json' | 'jsonc';
export type Translate = (key: string, params?: Record<string, string | number>) => string;

/** UI bounds shared with the preview implementation. */
export const LIMITS = { bytes: 768 * 1024, depth: 128, tokens: 24000, nodes: 500, rows: 2000, rowLength: 4096 };

export type Analysis =
  | { kind: 'valid'; text: string; root: Node; nodes: number; warnings: string[] }
  | { kind: 'empty' | 'invalid' | 'limited'; message: string; offset?: number; length?: number };

export function analyze(text: string, mode: LanguageMode, t: Translate): Analysis {
  if (!text.trim()) return { kind: 'empty', message: t('message.json.empty') };
  if (new TextEncoder().encode(text).length > LIMITS.bytes) {
    return { kind: 'limited', message: t('message.limit.bytes') };
  }
  // Scan linearly before building the recursive parser: braces in strings and comments are not nesting.
  const scanner = createScanner(text, false);
  let depth = 0;
  let tokens = 0;
  for (let token = scanner.scan(); token !== SyntaxKind.EOF; token = scanner.scan()) {
    if (++tokens > LIMITS.tokens) return { kind: 'limited', message: t('message.limit.tokens') };
    if (token === SyntaxKind.OpenBraceToken || token === SyntaxKind.OpenBracketToken) {
      if (++depth > LIMITS.depth) return { kind: 'limited', message: t('message.limit.depth') };
    }
    if (token === SyntaxKind.CloseBraceToken || token === SyntaxKind.CloseBracketToken) depth--;
    if ((token === SyntaxKind.StringLiteral || token === SyntaxKind.NumericLiteral) && scanner.getTokenLength() > LIMITS.rowLength) {
      return { kind: 'limited', message: t('message.limit.rowLength') };
    }
  }
  const errors: ParseError[] = [];
  const root = parseTree(text, errors, {
    allowTrailingComma: mode === 'jsonc',
    disallowComments: mode === 'json',
    allowEmptyContent: false,
  });
  if (errors.length || !root) {
    const first = errors[0];
    const detail = first ? printParseErrorCode(first.error).replace(/([a-z])([A-Z])/g, '$1 $2') : '';
    return {
      kind: 'invalid',
      message: detail ? `${t('message.invalid.json')}: ${detail}` : t('message.invalid.json'),
      offset: first?.offset,
      length: first?.length,
    };
  }
  const pending = [root];
  let rows = 0;
  let nodes = 0;
  const warnings: string[] = [];
  while (pending.length) {
    const node = pending.pop()!;
    if (node.type === 'object') {
      nodes++;
      rows += node.children?.length ?? 0;
      const keys = new Set<string>();
      for (const property of node.children ?? []) {
        const key = property.children?.[0]?.value;
        if (keys.has(key) && !warnings.includes(t('message.warning.duplicateKeys'))) {
          warnings.push(t('message.warning.duplicateKeys'));
        }
        keys.add(key);
      }
    } else if (node.type === 'array') {
      if (!node.parent || node.parent.type === 'array') nodes++;
    } else if (!node.parent || node.parent.type === 'array') nodes++;
    if (rows > LIMITS.rows) return { kind: 'limited', message: t('message.limit.rows') };
    if (nodes > LIMITS.nodes) return { kind: 'limited', message: t('message.limit.nodes') };
    if (node.children) pending.push(...node.children);
  }
  return { kind: 'valid', text, root, nodes, warnings };
}

export function pathLabel(path: JSONPath = []): string {
  return '$' + path.map((part) => typeof part === 'number'
    ? '[' + part + ']'
    : /^[A-Za-z_$][\w$]*$/.test(part)
      ? '.' + part
      : '[' + JSON.stringify(part) + ']').join('');
}

export function sourceAt(text: string, root: Node, path: JSONPath) {
  const node = findNodeAtLocation(root, path);
  return node
    ? { text: text.slice(node.offset, node.offset + node.length), offset: node.offset, length: node.length, type: node.type }
    : null;
}
