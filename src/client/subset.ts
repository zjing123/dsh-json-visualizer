import {
  findNodeAtLocation, parseTree, type JSONPath, type Node, type ParseError,
} from 'jsonc-parser';

/** Parse the JSON text used by the tree so a node can be copied without losing large numbers. */
export function parseJsonTree(source: string): Node | null {
  const errors: ParseError[] = [];
  return parseTree(source, errors, { allowTrailingComma: true }) ?? null;
}

/** Locate one node in the parsed tree. */
export function jsonNodeAt(root: Node | null, path: JSONPath): Node | null {
  if (root === null) return null;
  return findNodeAtLocation(root, path) ?? null;
}

/**
 * Pretty-print one node as a standalone JSON document. Number literal spelling is
 * copied from the source, so values beyond JavaScript's safe integer range survive.
 */
export function nodeToJson(source: string, node: Node, depth = 0): string {
  const pad = '  '.repeat(depth);
  const childPad = '  '.repeat(depth + 1);
  if (node.type === 'object') {
    const members = node.children ?? [];
    if (members.length === 0) return '{}';
    const lines = members.map((member) => {
      const keyNode = member.children?.[0];
      const valueNode = member.children?.[1];
      const key = keyNode?.type === 'string' ? JSON.stringify(keyNode.value ?? '') : '""';
      return `${childPad}${key}: ${valueNode ? nodeToJson(source, valueNode, depth + 1) : 'null'}`;
    });
    return `{\n${lines.join(',\n')}\n${pad}}`;
  }
  if (node.type === 'array') {
    const items = node.children ?? [];
    if (items.length === 0) return '[]';
    const lines = items.map((item) => `${childPad}${nodeToJson(source, item, depth + 1)}`);
    return `[\n${lines.join(',\n')}\n${pad}]`;
  }
  if (node.type === 'string') return JSON.stringify(node.value ?? '');
  if (node.type === 'number') return source.slice(node.offset, node.offset + node.length);
  if (node.type === 'boolean') return node.value === true ? 'true' : 'false';
  if (node.type === 'null') return 'null';
  return 'null';
}

/** Compact one-line JSON for the same node, keeping the source number spelling. */
export function nodeToCompactJson(source: string, node: Node): string {
  if (node.type === 'object') {
    const members = node.children ?? [];
    return `{${members.map((member) => {
      const keyNode = member.children?.[0];
      const valueNode = member.children?.[1];
      const key = keyNode?.type === 'string' ? JSON.stringify(keyNode.value ?? '') : '""';
      return `${key}:${valueNode ? nodeToCompactJson(source, valueNode) : 'null'}`;
    }).join(',')}}`;
  }
  if (node.type === 'array') {
    return `[${(node.children ?? []).map((item) => nodeToCompactJson(source, item)).join(',')}]`;
  }
  if (node.type === 'string') return JSON.stringify(node.value ?? '');
  if (node.type === 'number') return source.slice(node.offset, node.offset + node.length);
  if (node.type === 'boolean') return node.value === true ? 'true' : 'false';
  if (node.type === 'null') return 'null';
  return 'null';
}
