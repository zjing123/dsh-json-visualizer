import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parse, type JSONPath } from 'jsonc-parser';
import { copyText } from './clipboard';
import type { SourceValue } from './data/formats';
import type { Translate } from './data/json';
import { jsonNodeAt, nodeToCompactJson, nodeToJson, parseJsonTree } from './subset';

type Container = Record<string, unknown> | unknown[];
type ValueKind = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null' | 'other';
type ParentKind = 'object' | 'array' | null;

export type TreeViewProps = {
  json: string;
  formatLabel: string;
  inspect: (path: JSONPath) => SourceValue | null;
  t: Translate;
  onShowSource: () => void;
  onReveal?: (offset: number, length: number) => void;
  inspectorOpen: boolean;
  onInspectorClose: () => void;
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

function collectContainerPaths(value: unknown, path: JSONPath = [], out: string[] = []): string[] {
  if (!isContainer(value)) return out;
  out.push(selectionId(path));
  for (const [key, child] of entriesOf(value)) {
    if (isContainer(child)) collectContainerPaths(child, [...path, key], out);
  }
  return out;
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

type InspectorProps = {
  t: Translate;
  path: string;
  nodeKey: string;
  prettyJson: string;
  compactJson: string;
  compact: boolean;
  onToggleCompact: () => void;
  copyValueText: string;
  inspection: SourceValue | null;
  onReveal?: (offset: number, length: number) => void;
  onClose: () => void;
  showValues: boolean;
  showIndexes: boolean;
  showLengths: boolean;
  onShowValuesChange: (value: boolean) => void;
  onShowIndexesChange: (value: boolean) => void;
  onShowLengthsChange: (value: boolean) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onExpandNode: () => void;
  onScrollToNode: () => void;
};

function NodeInspector(props: InspectorProps) {
  const { t } = props;
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);
  const copy = async (text: string) => {
    const ok = await copyText(text);
    setStatus(ok ? 'copied' : 'failed');
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus('idle'), 1800);
  };
  const displayJson = props.compact ? props.compactJson : props.prettyJson;
  const statusText = status === 'copied' ? t('tree.copied') : status === 'failed' ? t('tree.copyFailed') : '';

  return (
    <aside className="dsh-jv-tree-inspector" aria-label={t('tree.inspectorTitle')}>
      <div className="dsh-jv-tree-inspector-row">
        <span className="dsh-jv-tree-inspector-label">{t('inspector.path')}</span>
        <input
          className="dsh-jv-tree-inspector-input"
          type="text"
          readOnly
          value={props.path}
          aria-label={t('inspector.path')}
          title={props.path}
        />
        <button
          type="button"
          className="dsh-jv-icon-button"
          aria-label={t('inspector.close')}
          title={t('inspector.close')}
          onClick={props.onClose}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12 M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="dsh-jv-tree-inspector-row">
        <span className="dsh-jv-tree-inspector-label">{t('tree.key')}</span>
        <input
          className="dsh-jv-tree-inspector-input is-key"
          type="text"
          readOnly
          value={props.nodeKey}
          aria-label={t('tree.key')}
          title={props.nodeKey}
        />
        <div className="dsh-jv-tree-inspector-buttons">
          <button
            type="button"
            className="dsh-jv-button is-small"
            title={t('tree.copyValueTitle')}
            onClick={() => void copy(props.copyValueText)}
          >
            {t('tree.copyValue')}
          </button>
          <button
            type="button"
            className="dsh-jv-button is-small"
            title={t('tree.copyJson')}
            onClick={() => void copy(displayJson)}
          >
            {t('tree.copyJson')}
          </button>
          <button
            type="button"
            className="dsh-jv-button is-small"
            onClick={props.onToggleCompact}
          >
            {props.compact ? t('tree.format') : t('tree.compact')}
          </button>
        </div>
        <span className="dsh-jv-tree-inspector-status" role="status" aria-live="polite">{statusText}</span>
      </div>
      <textarea
        className="dsh-jv-tree-inspector-json"
        readOnly
        spellCheck={false}
        value={displayJson}
        aria-label={t('tree.inspectorTitle')}
      />
      <div className="dsh-jv-tree-inspector-actions">
        <button
          type="button"
          className="dsh-jv-button is-small"
          disabled={props.inspection === null || props.onReveal === undefined}
          onClick={() => {
            if (props.inspection !== null && props.onReveal !== undefined) {
              props.onReveal(props.inspection.offset, props.inspection.length);
            }
          }}
        >
          {t('inspector.reveal')}
        </button>
        <button type="button" className="dsh-jv-button is-small" onClick={props.onExpandAll}>
          {t('tree.expandAll')}
        </button>
        <button type="button" className="dsh-jv-button is-small" onClick={props.onCollapseAll}>
          {t('tree.collapseAll')}
        </button>
        <button type="button" className="dsh-jv-button is-small" onClick={props.onExpandNode}>
          {t('tree.expandNode')}
        </button>
        <button type="button" className="dsh-jv-button is-small" onClick={props.onScrollToNode}>
          {t('tree.scrollToNode')}
        </button>
      </div>
      <div className="dsh-jv-tree-inspector-options">
        <label className="dsh-jv-tree-inspector-check">
          <input
            type="checkbox"
            checked={props.showValues}
            onChange={(event) => props.onShowValuesChange(event.target.checked)}
          />
          <span>{t('tree.showValues')}</span>
        </label>
        <label className="dsh-jv-tree-inspector-check">
          <input
            type="checkbox"
            checked={props.showIndexes}
            onChange={(event) => props.onShowIndexesChange(event.target.checked)}
          />
          <span>{t('tree.showIndexes')}</span>
        </label>
        <label className="dsh-jv-tree-inspector-check">
          <input
            type="checkbox"
            checked={props.showLengths}
            onChange={(event) => props.onShowLengthsChange(event.target.checked)}
          />
          <span>{t('tree.showLengths')}</span>
        </label>
      </div>
    </aside>
  );
}

type TreeRowProps = {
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
  collapsed: ReadonlySet<string>;
  onToggle: (id: string) => void;
  showValues: boolean;
  showIndexes: boolean;
  showLengths: boolean;
};

function TreeRow({
  value, field, path, depth, parentKind, root, rootLabel, inspect, t,
  selected, onSelect, onHover, ancestors, isLast,
  collapsed, onToggle, showValues, showIndexes, showLengths,
}: TreeRowProps) {
  const [asTable, setAsTable] = useState(false);
  const container = isContainer(value);
  const kind = kindOf(value);
  const entries = container ? entriesOf(value) : [];
  const arrayCount = Array.isArray(value) ? value.length : null;
  const tableArray = isTableArray(value);
  const id = selectionId(path);
  const label = pathLabel(rootLabel, path);
  const expanded = !collapsed.has(id);
  const toggle = () => onToggle(id);
  const keyClass = keyClassFor(root, parentKind, kind);
  const current = selected === id;
  const showKey = !(parentKind === 'array' && !showIndexes && !container);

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
            {showKey && (
              <span className={`dsh-jv-tree-key ${keyClass}`}>{field === '' ? '""' : field}</span>
            )}
            {showKey && showValues && <span className="dsh-jv-tree-colon">:</span>}
            {!container && showValues && <ValueText value={value} path={path} inspect={inspect} />}
          </span>
          {showLengths && arrayCount !== null && (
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
                  collapsed={collapsed}
                  onToggle={onToggle}
                  showValues={showValues}
                  showIndexes={showIndexes}
                  showLengths={showLengths}
                />
              ))}
            </div>
          )
      )}
    </div>
  );
}

export function TreeView({
  json, formatLabel, inspect, t, onShowSource, onReveal, inspectorOpen, onInspectorClose,
}: TreeViewProps) {
  const parsed = useMemo(() => {
    try {
      return { ok: true as const, value: parse(json, [], { allowTrailingComma: true }) };
    } catch {
      return { ok: false as const, value: undefined };
    }
  }, [json]);
  const tree = useMemo(() => parseJsonTree(json), [json]);
  const [selectedPath, setSelectedPath] = useState<JSONPath>([]);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const [showValues, setShowValues] = useState(true);
  const [showIndexes, setShowIndexes] = useState(true);
  const [showLengths, setShowLengths] = useState(true);
  const [compact, setCompact] = useState(false);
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
  const selectedCompactJson = useMemo(() => {
    if (selectedNode !== null) return nodeToCompactJson(json, selectedNode);
    try {
      return JSON.stringify(selectedValue) ?? 'null';
    } catch {
      return 'null';
    }
  }, [json, selectedNode, selectedValue]);
  const copyValueText = useMemo(() => {
    if (selectedNode !== null) {
      if (selectedNode.type === 'string') return selectedNode.value ?? '';
      return nodeToJson(json, selectedNode);
    }
    try {
      return JSON.stringify(selectedValue, null, 2) ?? 'null';
    } catch {
      return 'null';
    }
  }, [json, selectedNode, selectedValue]);
  const containerIds = useMemo(
    () => (parsed.ok && parsed.value !== undefined ? collectContainerPaths(parsed.value) : []),
    [parsed],
  );
  const footerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const showPath = useCallback((label: string) => {
    const footer = footerRef.current;
    if (footer !== null) footer.textContent = label;
  }, []);
  const clearPath = useCallback(() => {
    const footer = footerRef.current;
    if (footer !== null) footer.textContent = '';
  }, []);
  const selectNode = useCallback((path: JSONPath) => {
    setSelectedPath(path);
    setCompact(false);
  }, []);
  const toggleCollapse = useCallback((id: string) => {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const expandAll = useCallback(() => setCollapsed(new Set()), []);
  const collapseAll = useCallback(() => setCollapsed(new Set(containerIds)), [containerIds]);
  const expandNode = useCallback(() => {
    const keep = new Set<string>();
    for (let index = 0; index < selectedPath.length; index += 1) {
      keep.add(selectionId(selectedPath.slice(0, index)));
    }
    keep.add(selectionId(selectedPath));
    setCollapsed(new Set(containerIds.filter((id) => !keep.has(id))));
  }, [containerIds, selectedPath]);
  const scrollToNode = useCallback(() => {
    const ancestors = new Set<string>();
    for (let index = 0; index < selectedPath.length; index += 1) {
      ancestors.add(selectionId(selectedPath.slice(0, index)));
    }
    if (ancestors.size > 0) {
      setCollapsed((previous) => {
        const next = new Set(previous);
        let changed = false;
        for (const id of ancestors) if (next.delete(id)) changed = true;
        return changed ? next : previous;
      });
    }
    requestAnimationFrame(() => {
      scrollRef.current?.querySelector<HTMLElement>('.dsh-jv-tree-node.is-current')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }, [selectedPath]);

  useEffect(() => {
    setSelectedPath([]);
    setCompact(false);
    setCollapsed(new Set());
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
      <div className="dsh-jv-tree-body">
        <div
          ref={scrollRef}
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
            onSelect={selectNode}
            onHover={showPath}
            ancestors={[]}
            isLast
            collapsed={collapsed}
            onToggle={toggleCollapse}
            showValues={showValues}
            showIndexes={showIndexes}
            showLengths={showLengths}
          />
        </div>
        {inspectorOpen && (
          <NodeInspector
            t={t}
            path={pathLabel(formatLabel, selectedPath)}
            nodeKey={selectedPath.length === 0 ? formatLabel : String(selectedPath[selectedPath.length - 1])}
            prettyJson={selectedJson}
            compactJson={selectedCompactJson}
            compact={compact}
            onToggleCompact={() => setCompact((value) => !value)}
            copyValueText={copyValueText}
            inspection={inspect(selectedPath)}
            onReveal={onReveal}
            onClose={onInspectorClose}
            showValues={showValues}
            showIndexes={showIndexes}
            showLengths={showLengths}
            onShowValuesChange={setShowValues}
            onShowIndexesChange={setShowIndexes}
            onShowLengthsChange={setShowLengths}
            onExpandAll={expandAll}
            onCollapseAll={collapseAll}
            onExpandNode={expandNode}
            onScrollToNode={scrollToNode}
          />
        )}
      </div>
      <div
        ref={footerRef}
        className="dsh-jv-tree-footer"
        role="status"
        aria-live="polite"
      />
    </div>
  );
}
