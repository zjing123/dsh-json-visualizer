import { createScanner, SyntaxKind, type JSONPath } from 'jsonc-parser';
import {
  Lexer, isAlias, isMap, isScalar, isSeq, parseAllDocuments,
  type Document, type Node as YAMLNode,
} from 'yaml';
import { analyze, sourceAt, LIMITS, type LanguageMode, type Translate } from './json';

export type SourceFormat = 'json' | 'yaml';
export type DetectedFormat = LanguageMode | 'yaml';
export type SourceValue = { text: string; type: string; offset: number; length: number; line: number; column: number };
export type DocumentAnalysis =
  | {
    kind: 'valid'; text: string; json: string; mode: DetectedFormat; nodes: number; warnings: string[];
    inspect(path: JSONPath): SourceValue | null;
  }
  | { kind: 'empty' | 'invalid' | 'limited'; mode: DetectedFormat; message: string; offset?: number; length?: number };

function jsonMode(text: string): LanguageMode {
  const scanner = createScanner(text, false);
  let previous: SyntaxKind | undefined;
  for (let token = scanner.scan(); token !== SyntaxKind.EOF; token = scanner.scan()) {
    if (token === SyntaxKind.LineCommentTrivia || token === SyntaxKind.BlockCommentTrivia) return 'jsonc';
    if (token === SyntaxKind.Trivia || token === SyntaxKind.LineBreakTrivia) continue;
    if (previous === SyntaxKind.CommaToken
      && (token === SyntaxKind.CloseBraceToken || token === SyntaxKind.CloseBracketToken)) return 'jsonc';
    previous = token;
  }
  return 'json';
}

function locate(text: string) {
  const lines = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') lines.push(i + 1);
  return (value: { text: string; type: string; offset: number; length: number }): SourceValue => {
    let lo = 0;
    let hi = lines.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid] <= value.offset) lo = mid;
      else hi = mid;
    }
    return { ...value, line: lo + 1, column: value.offset - lines[lo] + 1 };
  };
}

export function analyzeDocument(text: string, sourceFormat: SourceFormat, t: Translate): DocumentAnalysis {
  if (sourceFormat === 'yaml') return analyzeYAML(text, t);
  const mode = jsonMode(text);
  const result = analyze(text, mode, t);
  if (result.kind !== 'valid') return { ...result, mode };
  const location = locate(text);
  return {
    kind: 'valid',
    text,
    json: text,
    mode,
    nodes: result.nodes,
    warnings: result.warnings,
    inspect(path) {
      const value = sourceAt(text, result.root, path);
      return value ? location(value) : null;
    },
  };
}

class PreviewError extends Error {
  constructor(message: string, readonly kind: 'invalid' | 'limited', readonly offset = 0) {
    super(message);
  }
}

// Lex before composing the recursive source AST. Scalar and comment contents are not nesting.
function preflightYAML(text: string, t: Translate) {
  if (new TextEncoder().encode(text).length > LIMITS.bytes) throw new PreviewError(t('message.limit.bytes'), 'limited');
  const indents = [0];
  let lineStart = true;
  let indent = 0;
  let inline = 0;
  let flow = 0;
  let tokens = 0;
  let scalar = false;
  for (const token of new Lexer().lex(text)) {
    if (++tokens > LIMITS.tokens) throw new PreviewError(t('message.limit.tokens'), 'limited');
    if (token === '\n' || token === '\r\n') {
      lineStart = true;
      indent = 0;
      inline = 0;
      continue;
    }
    if (token === '\x1f') {
      scalar = true;
      continue;
    }
    if (token === '\x02' || token === '\uFEFF') continue;
    if (/^[ \t]+$/.test(token)) {
      if (lineStart) indent += token.length;
      continue;
    }
    if (token.startsWith('#')) continue;
    if (lineStart) {
      while (indents.length > 1 && indent < indents[indents.length - 1]) indents.pop();
      if (indent > indents[indents.length - 1]) indents.push(indent);
      lineStart = false;
    }
    if (!scalar && (token === '[' || token === '{')) flow++;
    if (!scalar && (token === ']' || token === '}')) flow = Math.max(0, flow - 1);
    if (!scalar && (token === '-' || token === '?')) inline++;
    if (flow + indents.length - 1 + inline > LIMITS.depth) {
      throw new PreviewError(t('message.limit.depth'), 'limited');
    }
    if (scalar && token.length > LIMITS.rowLength) {
      throw new PreviewError(t('message.limit.rowLength'), 'limited');
    }
    scalar = false;
  }
}

function analyzeYAML(text: string, t: Translate): DocumentAnalysis {
  const mode = 'yaml' as const;
  if (!text.trim()) return { kind: 'empty', mode, message: t('message.yaml.empty') };
  try {
    preflightYAML(text, t);
    const documents = parseAllDocuments(text, {
      intAsBigInt: true,
      keepSourceTokens: true,
      uniqueKeys: true,
      merge: false,
      logLevel: 'silent',
    });
    for (const document of documents) {
      const error = document.errors[0];
      if (error) throw new PreviewError(`${t('message.invalid.yaml')}: ${error.message.split('\n')[0]}`, 'invalid', error.pos[0]);
    }
    if (!documents.length || (documents.length === 1 && !documents[0].contents)) {
      return { kind: 'empty', mode, message: t('message.yaml.empty') };
    }
    const sources = new Map<string, SourceValue>();
    const location = locate(text);
    const parts: string[] = [];
    const active = new Set<YAMLNode>();
    let work = 0;
    let aliases = 0;
    let bytes = 0;
    function append(value: string) {
      bytes += new TextEncoder().encode(value).length;
      if (bytes > LIMITS.bytes) throw new PreviewError(t('message.limit.bytes'), 'limited');
      parts.push(value);
    }
    function emit(node: YAMLNode | null, path: JSONPath, document: Document, depth: number) {
      if (++work > LIMITS.tokens) throw new PreviewError(t('message.limit.tokens'), 'limited');
      if (depth > LIMITS.depth) throw new PreviewError(t('message.limit.depth'), 'limited');
      const range = node?.range;
      const type = isAlias(node) ? 'alias' : isMap(node) ? 'object' : isSeq(node) ? 'array'
        : isScalar(node) ? (node.value === null ? 'null' : typeof node.value === 'bigint' ? 'number' : typeof node.value) : 'null';
      const offset = range?.[0] ?? 0;
      const length = range ? range[1] - range[0] : 0;
      const key = JSON.stringify(path);
      if (!sources.has(key)) sources.set(key, location({ text: text.slice(offset, offset + length), type, offset, length }));
      if (!node) {
        append('null');
        return;
      }
      if (active.has(node)) throw new PreviewError(t('message.yaml.cycle'), 'limited', offset);
      active.add(node);
      if (isAlias(node)) {
        if (++aliases > 100) throw new PreviewError(t('message.yaml.aliases'), 'limited', offset);
        const target = node.resolve(document);
        if (!target) throw new PreviewError(t('message.yaml.noAnchor'), 'invalid', offset);
        emit(target, path, document, depth + 1);
      } else if (isMap(node)) {
        append('{');
        const keys = new Set<string>();
        node.items.forEach((pair, index) => {
          if (!isScalar(pair.key)) throw new PreviewError(t('message.yaml.complexKey'), 'limited', offset);
          const name = String(pair.key.value);
          if (keys.has(name)) {
            throw new PreviewError(t('message.yaml.overlappingKeys'), 'limited', pair.key.range?.[0]);
          }
          keys.add(name);
          if (index) append(',');
          append(JSON.stringify(name) + ':');
          emit(pair.value as YAMLNode | null, [...path, name], document, depth + 1);
        });
        append('}');
      } else if (isSeq(node)) {
        append('[');
        node.items.forEach((item, index) => {
          if (index) append(',');
          emit(item as YAMLNode | null, [...path, index], document, depth + 1);
        });
        append(']');
      } else if (isScalar(node)) {
        const value = node.value;
        if (typeof value === 'number' || typeof value === 'bigint') {
          if (typeof value === 'number' && !Number.isFinite(value)) {
            throw new PreviewError(t('message.yaml.nonFinite'), 'limited', offset);
          }
          const literal = node.source;
          append(literal && /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(literal) ? literal : String(value));
        } else {
          if (typeof value === 'string' && value.length > LIMITS.rowLength) {
            throw new PreviewError(t('message.limit.rowLength'), 'limited', offset);
          }
          append(JSON.stringify(value) ?? 'null');
        }
      }
      active.delete(node);
    }
    if (documents.length > 1) {
      sources.set('[]', location({ text, type: 'documents', offset: 0, length: text.length }));
      append('[');
      documents.forEach((document, index) => {
        if (index) append(',');
        emit(document.contents, [index], document, 0);
      });
      append(']');
    } else emit(documents[0].contents, [], documents[0], 0);
    const json = parts.join('');
    const graph = analyze(json, 'json', t);
    if (graph.kind !== 'valid') return { ...graph, mode };
    return {
      kind: 'valid',
      text,
      json,
      mode,
      nodes: graph.nodes,
      warnings: documents.flatMap((document) => document.warnings.map((warning) => warning.message.split('\n')[0])),
      inspect: (path) => sources.get(JSON.stringify(path)) ?? null,
    };
  } catch (error) {
    if (error instanceof PreviewError) {
      return { kind: error.kind, mode, message: error.message, offset: error.offset, length: 1 };
    }
    return {
      kind: 'invalid',
      mode,
      message: error instanceof Error ? error.message : t('message.yaml.parse'),
    };
  }
}
