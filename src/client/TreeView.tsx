import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parse, type JSONPath } from 'jsonc-parser';
import type { SourceValue } from './data/formats';
import type { Translate } from './data/json';

type Container = Record<string, unknown> | unknown[];
type ValueKind = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null' | 'other';

export type TreeViewProps = {
  json: string;
  formatLabel: string;
  inspect: (path: JSONPath) => SourceValue | null;
  t: Translate;
  onShowSource: () => void;
};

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

function entriesOf(value: Container): (readonly [string | number, unknown])[] {
  if (Array.isArray(value)) return value.map((item, index) => [index, item] as const);
  return Object.keys(value).map((key) => [key, (value as Record<string, unknown>)[key]] as const);
}

function treePathLabel(rootLabel: string, path: JSONPath): string {
  let result = rootLabel;
  for (const part of path) {
    if (typeof part === 'number') {
      result += `[${part}]`;
    } else if (/^[A-Za-z_$][\w$]*$/.test(part)) {
      result += `.${part}`;
    } else if (/^\d+$/.test(part)) {
      result += `[${part}]`;
    } else {
      result += `[${JSON.stringify(part)}]`;
    }
  }
  return result;
}

function valueClass(kind: ValueKind): string {
  return kind === 'object' || kind === 'array' ? 'is-other' : `is-${kind}`;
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
  } else if (kind === 'boolean') {
    text = String(value);
  } else {
    text = String(value);
  }
  return <span className={`dsh-jv-tree-value ${valueClass(kind)}`}>{text}</span>;
}

function ContainerSummary({ value, t }: { value: unknown; t: Translate }) {
  if (!Array.isArray(value)) return null;
  const count = value.length;
  const hasObjects = value.some((item) => item !== null && typeof item === 'object' && !Array.isArray(item));
  return (
    <>
      <span className="dsh-jv-tree-count" title={t('tree.items', { count })}>{count}</span>
      {hasObjects && (
        <span className="dsh-jv-tree-grid" aria-hidden="true" title={t('tree.grid')}>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2">
            <rect x="1.5" y="1.5" width="3.5" height="3.5" />
            <rect x="7" y="1.5" width="3.5" height="3.5" />
            <rect x="1.5" y="7" width="3.5" height="3.5" />
            <rect x="7" y="7" width="3.5" height="3.5" />
          </svg>
        </span>
      )}
    </>
  );
}

function TreeRoot({
  data, formatLabel, inspect, t, onHover,
}: {
  data: unknown;
  formatLabel: string;
  inspect: TreeViewProps['inspect'];
  t: Translate;
  onHover: (label: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const container = isContainer(data);
  const kind = kindOf(data);
  const entries = container ? entriesOf(data) : [];
  const toggle = () => setExpanded((value) => !value);
  return (
    <div className="dsh-jv-tree-node" role="treeitem" aria-level={1} aria-expanded={container ? expanded : undefined}>
      <div className="dsh-jv-tree-row">
        <div
          className="dsh-jv-tree-content"
          onMouseOver={(event) => {
            event.stopPropagation();
            onHover(formatLabel);
          }}
        >
          {container
            ? (
              <button
                type="button"
                className="dsh-jv-tree-toggle"
                aria-label={expanded ? t('tree.collapse') : t('tree.expand')}
                aria-expanded={expanded}
                onClick={toggle}
                onFocus={() => onHover(formatLabel)}
              >
                {expanded ? '−' : '+'}
              </button>
            )
            : <span className="dsh-jv-tree-toggle-spacer" aria-hidden="true" />}
          <span
            className={`dsh-jv-tree-pill${container ? ' is-clickable' : ''}`}
            onClick={container ? toggle : undefined}
          >
            {formatLabel}
          </span>
          {container
            ? <ContainerSummary value={data} t={t} />
            : <ValueText value={data} path={[]} inspect={inspect} />}
        </div>
      </div>
      {container && expanded && (
        <div role="group">
          {entries.map(([key, value]) => (
            <TreeRow
              key={String(key)}
              value={value}
              field={String(key)}
              path={[key]}
              depth={1}
              parentKind={kind === 'array' ? 'array' : 'object'}
              rootLabel={formatLabel}
              inspect={inspect}
              t={t}
              onHover={onHover}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TreeRow({
  value, field, path, depth, parentKind, rootLabel, inspect, t, onHover,
}: {
  value: unknown;
  field: string;
  path: JSONPath;
  depth: number;
  parentKind: 'object' | 'array';
  rootLabel: string;
  inspect: TreeViewProps['inspect'];
  t: Translate;
  onHover: (label: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const container = isContainer(value);
  const kind = kindOf(value);
  const entries = container ? entriesOf(value) : [];
  const keyClass = parentKind === 'array'
    ? 'is-array'
    : kind === 'array'
      ? 'is-array'
      : kind === 'object'
        ? 'is-object'
        : 'is-primitive';
  const label = treePathLabel(rootLabel, path);
  const toggle = () => setExpanded((value) => !value);
  return (
    <div className="dsh-jv-tree-node" role="treeitem" aria-level={depth + 1} aria-expanded={container ? expanded : undefined}>
      <div className="dsh-jv-tree-row">
        {Array.from({ length: depth }, (_, index) => (
          <span key={index} className="dsh-jv-tree-guide" aria-hidden="true" />
        ))}
        <div
          className="dsh-jv-tree-content"
          onMouseOver={(event) => {
            event.stopPropagation();
            onHover(label);
          }}
        >
          {container
            ? (
              <button
                type="button"
                className="dsh-jv-tree-toggle"
                aria-label={expanded ? t('tree.collapse') : t('tree.expand')}
                aria-expanded={expanded}
                onClick={toggle}
                onFocus={() => onHover(label)}
              >
                {expanded ? '−' : '+'}
              </button>
            )
            : <span className="dsh-jv-tree-toggle-spacer" aria-hidden="true" />}
          <span
            className={`dsh-jv-tree-key ${keyClass}${container ? ' is-clickable' : ''}`}
            onClick={container ? toggle : undefined}
          >
            {field}
          </span>
          <span className="dsh-jv-tree-colon">:</span>
          {container
            ? <ContainerSummary value={value} t={t} />
            : <ValueText value={value} path={path} inspect={inspect} />}
        </div>
      </div>
      {container && expanded && (
        <div role="group">
          {entries.map(([key, child]) => (
            <TreeRow
              key={String(key)}
              value={child}
              field={String(key)}
              path={[...path, key]}
              depth={depth + 1}
              parentKind={kind === 'array' ? 'array' : 'object'}
              rootLabel={rootLabel}
              inspect={inspect}
              t={t}
              onHover={onHover}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function TreeView({ json, formatLabel, inspect, t, onShowSource }: TreeViewProps) {
  const parsed = useMemo(() => {
    try {
      return { ok: true as const, value: parse(json, [], { allowTrailingComma: true }) };
    } catch {
      return { ok: false as const, value: undefined };
    }
  }, [json]);
  const footerRef = useRef<HTMLDivElement>(null);
  const showPath = useCallback((label: string) => {
    const footer = footerRef.current;
    if (footer === null) return;
    footer.textContent = label;
    footer.dataset.visible = 'true';
  }, []);
  const clearPath = useCallback(() => {
    const footer = footerRef.current;
    if (footer === null) return;
    footer.textContent = '';
    footer.dataset.visible = 'false';
  }, []);

  useEffect(() => {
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
      <div
        className="dsh-jv-tree-scroll"
        role="tree"
        aria-label={t('tree.label')}
        onMouseLeave={clearPath}
      >
        <TreeRoot
          data={parsed.value}
          formatLabel={formatLabel}
          inspect={inspect}
          t={t}
          onHover={showPath}
        />
      </div>
      <div
        ref={footerRef}
        className="dsh-jv-tree-footer"
        data-visible="false"
        role="status"
        aria-live="polite"
      />
    </div>
  );
}
