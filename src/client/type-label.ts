const KNOWN_TYPES = new Set([
  'object', 'array', 'string', 'number', 'boolean', 'null', 'alias', 'documents',
]);

export function typeLabel(type: string, t: (key: string) => string): string {
  return KNOWN_TYPES.has(type) ? t('type.' + type) : type;
}
