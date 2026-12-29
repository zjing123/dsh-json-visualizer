import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parse, type JSONPath } from 'jsonc-parser';
import { copyText } from './clipboard';
import type { SourceValue } from './data/formats';
import type { Translate } from './data/json';
import { jsonNodeAt, nodeToJson, parseJsonTree } from './subset';
import { typeLabel } from './type-label';

type Container = Record<string, unknown> | unknown[];
type ValueKind = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null' | 'other';
type ParentKind = 'object' | 'array' | null;

export type TreeViewProps = {
  json: string;
  formatLabel: string;
  inspect: (path: JSONPath) => SourceValue | null;
  t: Translate;
  onShowSource: () => void;
  inspectorOpen: boolean;
};

const TOGGLE_INDENT = 20;

function kindOf(value: unknown): ValueKind {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'object') return 'object';
  if (typeof value === 'string') return 'string';
  if (typeof value === 'number' || typeof value === 'bigint') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  return 'other';
}

function isContainer(value: unknown): value is Container {
  return typeof value === 'object' && value !== null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function entriesOf(value: Container): (readonly [string | number, unknown])[] {
  if (Array.isArray(value)) return value.map((item, index) => [index, item] as const);
  return Object.keys(value).map((key) => [key, (value as Record<string, unknown>)[key]] as const);
}

function pathLabel(rootLabel: string, path: JSONPath): string {
  let result = rootLabel;
  for (const part of path) {
    if (typeof part === 'number' || /^\d+$/.test(part)) {
      result += `[${part}]`;
    } else if (/^[a-zA-Z_]\w*$/.test(part)) {
      result += `.${part}`;
    } else {
      result += `[${JSON.stringify(part)}]`;
    }
  }
  return result;
}

function selectionId(path: JSONPath): string {
  return JSON.stringify(path);
}

function valueAtPath(value: unknown, path: JSONPath): unknown {
  let current = value;
  for (const part of path) {
    if (current === null || typeof current !== 'object') return undefined;
    if (Array.isArray(current)) {
      if (typeof part !== 'number') return undefined;
      current = current[part];
    } else {
      if (typeof part !== 'string') return undefined;
      current = (current as Record<string, unknown>)[part];
    }
  }
  return current;
}

/**
 * Mirrors JSON-handle's isValidArray: at least two plain objects that share
 * the same keys, with only primitive cell values. Such an array can be shown
 * as a table instead of a tree.
 */
function isTableArray(value: unknown): value is Record<string, unknown>[] {
  if (!Array.isArray(value) || value.length < 2) return false;
  if (!isPlainObject(value[0])) return false;
  const firstKeys = Object.keys(value[0]).sort().join(',');
  for (const item of value) {
    if (!isPlainObject(item)) return false;
    if (Object.keys(item).sort().join(',') !== firstKeys) return false;
    for (const key of Object.keys(item)) {
      if (isContainer(item[key])) return false;
    }
  }
  return true;
}

function keyClassFor(root: boolean, parentKind: ParentKind, kind: ValueKind): string {
  if (!root && parentKind === 'array') return 'is-index';
  if (kind === 'array') return 'is-array';
  if (kind === 'object') return 'is-object';
  return 'is-primitive';
}

function cellText(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value) ?? String(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function ValueText({ value, path, inspect }: { value: unknown; path: JSONPath; inspect: TreeViewProps['inspect'] }) {
  const kind = kindOf(value);
  let text: string;
  if (kind === 'string') {
    text = value as string;
  } else if (kind === 'number') {
    const info = inspect(path);
    text = info?.type === 'number' ? info.text : String(value);
  } else if (kind === 'null') {
    text = 'null';
  } else {
    text = String(value);
  }
  return <span className={`dsh-jv-tree-value is-${kind}`}>{text}</span>;
}

function ArrayTable({ rows, marginLeft }: { rows: Record<string, unknown>[]; marginLeft: number }) {
  const columns = useMemo(() => Object.keys(rows[0] ?? {}), [rows]);
  return (
    <table className="dsh-jv-tree-table" style={{ marginLeft }}>
      <thead>
        <tr>
          <th scope="col" aria-label="#" />
          {columns.map((column) => <th key={column} scope="col">{column}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index}>
            <td>{index}</td>
            {columns.map((column) => (
              <td key={column}><p>{cellText(row[column])}</p></td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function NodeInspector({
  t, kind, path, json,
}: {
  t: Translate;
  kind: ValueKind;
  path: string;
  json: string;
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);
  const copy = async () => {
    const ok = await copyText(json);
    setStatus(ok ? 'copied' : 'failed');
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus('idle'), 1800);
  };

  return (
    <aside className="dsh-jv-tree-inspector" aria-label={t('tree.inspectorTitle')}>
      <div className="dsh-jv-tree-inspector-header">
        <span className="dsh-jv-tree-inspector-title">{t('tree.inspectorTitle')}</span>
        <span className="dsh-jv-tree-inspector-status" role="status" aria-live="polite">
          {status === 'copied' ? t('tree.copied') : status === 'failed' ? t('tree.copyFailed') : ''}
        </span>
        <button type="button" className="dsh-jv-button is-small" onClick={() => void copy()}>
          <svg
            width="12"
            height="12"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            aria-hidden="true"
          >
            <rect x="5.5" y="5.5" width="8" height="8" rx="1.2" />
            <path d="M3.5 10.5V3.5a1 1 0 0 1 1-1h7" />
          </svg>
          {t('tree.copyJson')}
        </button>
      </div>
      <div className="dsh-jv-tree-inspector-meta">
        <span className="dsh-jv-type">{typeLabel(kind, t)}</span>
        <span className="dsh-jv-tree-inspector-path">
          <span>{t('inspector.path')}</span>
          <code>{path}</code>
        </span>
      </div>
      <p className="dsh-jv-tree-inspector-hint">{t('tree.inspectorHint')}</p>
      <pre className="dsh-jv-tree-inspector-json" tabIndex={0}>{json}</pre>
    </aside>
  );
}

function TreeRow({
  value, field, path, depth, parentKind, root, rootLabel, inspect, t,
  selected, onSelect, onHover, ancestors, isLast,
}: {
  value: unknown;
  field: string;
  path: JSONPath;
  depth: number;
  parentKind: ParentKind;
  root: boolean;
  rootLabel: string;
  inspect: TreeViewProps['inspect'];
  t: Translate;
  selected: string;
  onSelect: (path: JSONPath) => void;
  onHover: (label: string) => void;
  /** One flag per ancestor column: whether that ancestor's guide line runs through this row. */
  ancestors: readonly boolean[];
  /** Whether this row is the last child of its parent; last rows close the guide line with a corner. */
  isLast: boolean;
}) {
  const [expanded, setExpanded] = useState(true);
  const [asTable, setAsTable] = useState(false);
  const container = isContainer(value);
  const kind = kindOf(value);
  const entries = container ? entriesOf(value) : [];
  const arrayCount = Array.isArray(value) ? value.length : null;
  const tableArray = isTableArray(value);
  const id = selectionId(path);
  const label = pathLabel(rootLabel, path);
  const toggle = () => setExpanded((current) => !current);
  const keyClass = keyClassFor(root, parentKind, kind);
  const current = selected === id;

  return (
    <div
      className={`dsh-jv-tree-node${current ? ' is-current' : ''}`}
      role="treeitem"
      aria-level={depth + 1}
      aria-expanded={container ? expanded : undefined}
      aria-selected={current}
    >
      <div className="dsh-jv-tree-row" onMouseEnter={() => onHover(label)}>
        {ancestors.map((line, index) => (
          <i
            key={index}
            className="dsh-jv-tree-guide"
            data-line={line ? 'true' : 'false'}
            aria-hidden="true"
          />
        ))}
        <span
          className="dsh-jv-tree-anchor"
          data-root={root ? 'true' : 'false'}
          data-last={isLast ? 'true' : 'false'}
        >
          {container
            ? (
              <button
                type="button"
                className="dsh-jv-tree-toggle"
                aria-label={expanded ? t('tree.collapse') : t('tree.expand')}
                aria-expanded={expanded}
                onClick={toggle}
              >
                <svg
                  width="9"
                  height="9"
                  viewBox="0 0 10 10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M2 5h6" />
                  {expanded ? null : <path d="M5 2v6" />}
                </svg>
              </button>
            )
            : <span className="dsh-jv-tree-toggle-spacer" aria-hidden="true" />}
        </span>
        <div className="dsh-jv-tree-box">
          <span
            className="dsh-jv-tree-span"
            role="button"
            tabIndex={0}
            onClick={() => onSelect(path)}
            onDoubleClick={container ? toggle : undefined}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelect(path);
              }
            }}
          >
            <span className={`dsh-jv-tree-key ${keyClass}`}>{field === '' ? '""' : field}</span>
            <span className="dsh-jv-tree-colon">:</span>
            {container ? null : <ValueText value={value} path={path} inspect={inspect} />}
          </span>
          {arrayCount !== null && (
            <span className="dsh-jv-tree-count" title={t('tree.items', { count: arrayCount })}>
              {arrayCount}
            </span>
          )}
          {tableArray && (
            <button
              type="button"
              className="dsh-jv-tree-table-toggle"
              data-table={asTable ? 'true' : 'false'}
              aria-pressed={asTable}
              aria-label={asTable ? t('tree.asTree') : t('tree.asTable')}
              title={asTable ? t('tree.asTree') : t('tree.asTable')}
              onClick={() => setAsTable((current) => !current)}
            >
              <span className="dsh-jv-tree-icon is-grid" aria-hidden="true">
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <rect x="2" y="2.5" width="12" height="11" rx="1" />
                  <path d="M2 6h12M2 9.5h12M6 2.5v11" />
                </svg>
              </span>
              <span className="dsh-jv-tree-icon is-tree" aria-hidden="true">
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <path d="M3 3.5h10M6 8h7M6 12.5h7M3 3.5v9M3 8h3M3 12.5h3" />
                </svg>
              </span>
            </button>
          )}
        </div>
      </div>
      {container && expanded && (
        tableArray && asTable
          ? <ArrayTable rows={value as Record<string, unknown>[]} marginLeft={(depth + 1) * TOGGLE_INDENT} />
          : (
            <div role="group">
              {entries.map(([key, child], index) => (
                <TreeRow
                  key={String(key)}
                  value={child}
                  field={String(key)}
                  path={[...path, key]}
                  depth={depth + 1}
                  parentKind={Array.isArray(value) ? 'array' : 'object'}
                  root={false}
                  rootLabel={rootLabel}
                  inspect={inspect}
                  t={t}
                  selected={selected}
                  onSelect={onSelect}
                  onHover={onHover}
                  ancestors={[...ancestors, root ? false : !isLast]}
                  isLast={index === entries.length - 1}
                />
              ))}
            </div>
          )
      )}
    </div>
  );
}

export function TreeView({ json, formatLabel, inspect, t, onShowSource, inspectorOpen }: TreeViewProps) {
  const parsed = useMemo(() => {
    try {
      return { ok: true as const, value: parse(json, [], { allowTrailingComma: true }) };
    } catch {
      return { ok: false as const, value: undefined };
    }
  }, [json]);
  const tree = useMemo(() => parseJsonTree(json), [json]);
  const [selectedPath, setSelectedPath] = useState<JSONPath>([]);
  const selectedId = selectionId(selectedPath);
  const selectedNode = useMemo(() => jsonNodeAt(tree, selectedPath), [tree, selectedPath]);
  const selectedValue = useMemo(
    () => valueAtPath(parsed.ok ? parsed.value : undefined, selectedPath),
    [parsed, selectedPath],
  );
  const selectedJson = useMemo(() => {
    if (selectedNode !== null) return nodeToJson(json, selectedNode);
    try {
      return JSON.stringify(selectedValue, null, 2) ?? 'null';
    } catch {
      return 'null';
    }
  }, [json, selectedNode, selectedValue]);
  const footerRef = useRef<HTMLDivElement>(null);
  const showPath = useCallback((label: string) => {
    const footer = footerRef.current;
    if (footer !== null) footer.textContent = label;
  }, []);
  const clearPath = useCallback(() => {
    const footer = footerRef.current;
    if (footer !== null) footer.textContent = '';
  }, []);

  useEffect(() => {
    setSelectedPath([]);
    clearPath();
  }, [json, clearPath]);

  if (!parsed.ok || parsed.value === undefined) {
    return (
      <div className="dsh-jv-tree-view">
        <div className="dsh-jv-empty is-invalid">
          <strong>{t('tree.error')}</strong>
          <button type="button" className="dsh-jv-button" onClick={onShowSource}>
            {t('view.source')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="dsh-jv-tree-view">
      <div className="dsh-jv-tree-layout">
        <div className="dsh-jv-tree-column">
          <div
            className="dsh-jv-tree-scroll"
            role="tree"
            aria-label={t('tree.label')}
            onMouseLeave={clearPath}
          >
            <TreeRow
              value={parsed.value}
              field={formatLabel}
              path={[]}
              depth={0}
              parentKind={null}
              root
              rootLabel={formatLabel}
              inspect={inspect}
              t={t}
              selected={selectedId}
              onSelect={(next) => setSelectedPath(next)}
              onHover={showPath}
              ancestors={[]}
              isLast
            />
          </div>
          <div
            ref={footerRef}
            className="dsh-jv-tree-footer"
            role="status"
            aria-live="polite"
          />
        </div>
        {inspectorOpen && (
          <NodeInspector
            t={t}
            kind={kindOf(selectedValue)}
            path={pathLabel(formatLabel, selectedPath)}
            json={selectedJson}
          />
        )}
      </div>
    </div>
  );
}
