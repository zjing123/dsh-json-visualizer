import { Component, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  JSONCrack, type JSONCrackRef, type NodeData, type LayoutDirection,
} from 'jsoncrack-react';
import {
  analyzeDocument, type DocumentAnalysis, type SourceFormat,
} from './data/formats';
import { LIMITS, pathLabel } from './data/json';
import { GraphTooltip } from './GraphTooltip';
import { en } from './locales';
import {
  getDefaultView, subscribeDefaultView, type ViewMode,
} from './preferences';
import { TreeView } from './TreeView';
import { typeLabel } from './type-label';

type Translate = (key: string, params?: Record<string, string | number>) => string;

const fallbackT: Translate = (key, params) => {
  const template = (en as Record<string, string>)[key] ?? key;
  return params
    ? template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''))
    : template;
};

const ICON_PATHS = {
  graph: 'M4 6h6v5H4z M14 3h6v5h-6z M14 16h6v5h-6z M10 8.5h4 M10 8.5V18.5 M10 18.5h4',
  source: 'M5 3h14v18H5z M9 7h6 M9 11h6 M9 15h4',
  fit: 'M8 3H3v5 M16 3h5v5 M3 16v5h5 M21 16v5h-5',
  root: 'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  minus: 'M5 12h14',
  plus: 'M5 12h14 M12 5v14',
  collapse: 'M4 4h16v16H4z M9 9h6v6H9z',
  expand: 'M9 9h6v6H9z M4 4h16v16H4z',
  grid: 'M4 4h16v16H4z M4 12h16 M12 4v16',
  close: 'M6 6l12 12 M18 6L6 18',
  panel: 'M4 5h16v14H4z M14 5v14',
} as const;

type IconName = keyof typeof ICON_PATHS;

function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

function pathOf(address: string): string {
  const withoutQuery = address.split(/[?#]/, 1)[0] ?? '';
  let decoded = withoutQuery;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    // Keep the raw address when it carries an invalid escape.
  }
  const marker = '/session/';
  const index = decoded.indexOf(marker);
  if (index !== -1) {
    const rest = decoded.slice(index + marker.length);
    const slash = rest.indexOf('/');
    if (slash !== -1) return rest.slice(slash + 1);
  }
  return decoded;
}

function formatOf(address: string): SourceFormat {
  const lower = pathOf(address).toLowerCase();
  return lower.endsWith('.yaml') || lower.endsWith('.yml') ? 'yaml' : 'json';
}

function lineOf(text: string, offset: number): number {
  let line = 1;
  const end = Math.min(Math.max(0, offset), text.length);
  for (let index = 0; index < end; index++) if (text.charCodeAt(index) === 10) line++;
  return line;
}

type Decoded = { text: string | null; failure: 'decode' | 'missing' | null };

function decodeContent(content: any): Decoded {
  try {
    if (content?.kind === 'bytes' && content.data && ArrayBuffer.isView(content.data)) {
      return { text: new TextDecoder('utf-8', { fatal: true }).decode(content.data), failure: null };
    }
    if (content?.kind === 'text' && typeof content.text === 'string') {
      return { text: content.text, failure: null };
    }
    return { text: null, failure: 'missing' };
  } catch {
    return { text: null, failure: 'decode' };
  }
}

class FallbackBoundary extends Component<
  { children: ReactNode; fallback: ReactNode; resetKey: string },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous: Readonly<{ children: ReactNode; fallback: ReactNode; resetKey: string }>) {
    if (previous.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

class GraphBoundary extends Component<
  { children: ReactNode; resetKey: string; title: string; body: string },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous: Readonly<{ children: ReactNode; resetKey: string; title: string; body: string }>) {
    if (previous.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="dsh-jv-empty is-invalid">
        <span className="dsh-jv-empty-icon"><Icon name="graph" size={38} /></span>
        <strong>{this.props.title}</strong>
        <p>{this.props.body}</p>
      </div>
    );
  }
}

export type VisualizerProps = {
  resourceAddress: string;
  content: any;
  wrap?: boolean;
  t?: Translate;
  useTheme?: (selector: (snapshot: any) => any) => any;
  renderFactorySlot?: (name: string, input: any, options?: any) => ReactNode;
  scrollportRef?: (scrollport: HTMLElement | null, navigation?: any) => void;
};

type ValidAnalysis = Extract<DocumentAnalysis, { kind: 'valid' }>;

function problemText(analysis: Exclude<DocumentAnalysis, { kind: 'valid' }>, tr: Translate, onReveal: (offset: number, length: number) => void, onShowSource: () => void) {
  const format = tr('format.' + analysis.mode);
  if (analysis.kind === 'empty') {
    return (
      <div className="dsh-jv-empty">
        <span className="dsh-jv-empty-icon"><Icon name="graph" size={38} /></span>
        <strong>{tr('graph.empty.title', { format })}</strong>
        <p>{analysis.message}</p>
        <span className="dsh-jv-empty-hint">{tr('graph.empty.ready')}</span>
      </div>
    );
  }
  if (analysis.kind === 'invalid') {
    return (
      <div className="dsh-jv-empty is-invalid">
        <span className="dsh-jv-empty-icon"><Icon name="graph" size={38} /></span>
        <strong>{tr('status.invalid', { format })}</strong>
        <p>{analysis.message}</p>
        {analysis.offset !== undefined && (
          <button
            type="button"
            className="dsh-jv-button"
            onClick={() => onReveal(analysis.offset!, analysis.length ?? 1)}
          >
            {tr('graph.showError')}
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="dsh-jv-empty is-limited">
      <span className="dsh-jv-empty-icon"><Icon name="graph" size={38} /></span>
      <strong>{tr('status.limited')}</strong>
      <p>{analysis.message}</p>
      <button type="button" className="dsh-jv-button" onClick={onShowSource}>
        {tr('view.source')}
      </button>
    </div>
  );
}

export function Visualizer(props: VisualizerProps) {
  const { content, wrap = true, t: providedT, useTheme } = props;
  const tr = providedT ?? fallbackT;
  const readTheme = useTheme ?? ((selector: (snapshot: any) => any) => selector(undefined));
  const colorScheme = readTheme((snapshot: any) => snapshot?.active?.colorScheme);
  const theme = colorScheme === 'dark' ? 'dark' : 'light';
  const tabsId = useId();
  const format = formatOf(props.resourceAddress);
  const decoded = useMemo(() => decodeContent(content), [content]);
  const text = decoded.text;
  const analysis = useMemo(
    () => (text === null ? null : analyzeDocument(text, format, tr)),
    [text, format, tr],
  );
  const valid = analysis?.kind === 'valid' ? analysis as ValidAnalysis : null;

  const [view, setViewState] = useState<ViewMode>(() => getDefaultView());
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const viewChosen = useRef(false);
  const setView = useCallback((next: ViewMode) => {
    viewChosen.current = true;
    setViewState(next);
  }, []);
  const [direction, setDirection] = useState<LayoutDirection>('RIGHT');
  const [grid, setGrid] = useState(true);
  const [selected, setSelected] = useState<NodeData | null>(null);
  const [nodes, setNodes] = useState<NodeData[]>([]);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [selection, setSelection] = useState<{ offset: number; length: number; revision: number } | null>(null);
  const [codeFailed, setCodeFailed] = useState(false);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [graphReady, setGraphReady] = useState(false);
  const [graphSlow, setGraphSlow] = useState(false);

  const graph = useRef<JSONCrackRef>(null);
  const graphHost = useRef<HTMLDivElement>(null);
  const sourceRef = useRef<HTMLPreElement>(null);
  const codeNavigation = useRef<{ revealLine?: (line: number) => void } | null>(null);
  const pendingReveal = useRef<number | null>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const codePath = useMemo(() => pathOf(props.resourceAddress), [props.resourceAddress]);

  const onCodeLoadFailure = useCallback(() => {
    codeNavigation.current = null;
    setCodeFailed(true);
  }, []);

  const bindSourceScrollport = useCallback((scroller: HTMLElement | null, navigation?: any) => {
    codeNavigation.current = navigation ?? null;
    props.scrollportRef?.(scroller, navigation);
    if (navigation && pendingReveal.current !== null) {
      navigation.revealLine?.(pendingReveal.current);
      pendingReveal.current = null;
    }
  }, [props.scrollportRef]);

  const fallbackSourceRef = useCallback((element: HTMLPreElement | null) => {
    sourceRef.current = element;
    props.scrollportRef?.(element);
  }, [props.scrollportRef]);

  useEffect(() => {
    setSelected(null);
    setNodes([]);
    setCollapsed([]);
    setSelection(null);
    setCodeFailed(false);
    setGraphError(null);
    setGraphReady(false);
    setGraphSlow(false);
    codeNavigation.current = null;
    pendingReveal.current = null;
  }, [text, format]);

  useEffect(() => {
    viewChosen.current = false;
    setViewState(getDefaultView());
  }, [props.resourceAddress]);

  useEffect(() => subscribeDefaultView(() => {
    if (!viewChosen.current) setViewState(getDefaultView());
  }), []);

  useEffect(() => {
    if (view !== 'source' || selection === null || text === null) return;
    const line = lineOf(text, selection.offset);
    if (codeNavigation.current?.revealLine) {
      codeNavigation.current.revealLine(line);
      pendingReveal.current = null;
    } else {
      pendingReveal.current = line;
    }
  }, [view, selection, text]);

  useEffect(() => {
    if (view !== 'source' || selection === null) return;
    const frame = requestAnimationFrame(() => {
      sourceRef.current?.querySelector('mark[data-dsh-jv-selection]')?.scrollIntoView({
        block: 'center',
        inline: 'nearest',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [view, selection, codeFailed]);

  useEffect(() => {
    if (view !== 'graph' || valid === null || graphReady || graphError !== null) {
      setGraphSlow(false);
      return;
    }
    const timer = setTimeout(() => setGraphSlow(true), 15000);
    return () => clearTimeout(timer);
  }, [view, valid, graphReady, graphError, text]);

  useEffect(() => {
    if (view !== 'graph' || selected === null) return;
    inspectorRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelected(null);
        event.preventDefault();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [view, selected]);

  if (text === null || analysis === null) {
    return (
      <div className="dsh-jv-root">
        <div className="dsh-jv-empty is-invalid">
          <span className="dsh-jv-empty-icon"><Icon name="graph" size={38} /></span>
          <strong>{tr('decode.title')}</strong>
          <p>{decoded.failure === 'decode' ? tr('decode.body') : tr('content.missing')}</p>
        </div>
      </div>
    );
  }

  const formatName = tr('format.' + analysis.mode);
  const statusText = analysis.kind === 'valid'
    ? tr('status.valid', { format: formatName })
    : analysis.kind === 'invalid'
      ? tr('status.invalid', { format: formatName })
      : analysis.kind === 'limited'
        ? tr('status.limited')
        : tr('status.empty', { format: formatName });
  const inspection = valid && selected ? valid.inspect(selected.path ?? []) : null;

  const reveal = (offset: number, length: number) => {
    setSelection({ offset, length: Math.max(1, length), revision: Date.now() });
    setView('source');
  };
  const showSource = () => setView('source');

  const highlighted = selection === null || text.length === 0
    ? text
    : (() => {
      const start = Math.max(0, Math.min(text.length, selection.offset));
      const end = Math.max(start, Math.min(text.length, start + Math.max(1, selection.length)));
      return (
        <>
          {text.slice(0, start)}
          <mark className="dsh-jv-mark" data-dsh-jv-selection>{text.slice(start, end)}</mark>
          {text.slice(end)}
        </>
      );
    })();

  const fallbackSource = (
    <pre
      ref={fallbackSourceRef}
      className={`dsh-jv-source${wrap ? ' is-wrap' : ''}`}
      style={{ whiteSpace: wrap ? 'pre-wrap' : 'pre' }}
      tabIndex={0}
      aria-label={tr('source.label')}
    >
      {highlighted}
    </pre>
  );

  return (
    <div className="dsh-jv-root" data-dsh-json-visualizer>
      <div className="dsh-jv-toolbar">
        <div className="dsh-jv-tabs" role="tablist" aria-label={tr('viewer.title')}>
          <button
            id={`${tabsId}-tab-graph`}
            type="button"
            role="tab"
            className="dsh-jv-tab"
            aria-selected={view === 'graph'}
            aria-controls={`${tabsId}-panel-graph`}
            onClick={() => setView('graph')}
          >
            {tr('view.graph')}
          </button>
          <button
            id={`${tabsId}-tab-tree`}
            type="button"
            role="tab"
            className="dsh-jv-tab"
            aria-selected={view === 'tree'}
            aria-controls={`${tabsId}-panel-tree`}
            onClick={() => setView('tree')}
          >
            {tr('view.tree')}
          </button>
          <button
            id={`${tabsId}-tab-source`}
            type="button"
            role="tab"
            className="dsh-jv-tab"
            aria-selected={view === 'source'}
            aria-controls={`${tabsId}-panel-source`}
            onClick={() => setView('source')}
          >
            {tr('view.source')}
          </button>
        </div>
        <span className="dsh-jv-format">{formatName}</span>
        <span className="dsh-jv-status" role="status">
          <span className={`dsh-jv-status-dot is-${analysis.kind}`} aria-hidden="true" />
          {statusText}
        </span>
        {valid !== null && (
          <span className="dsh-jv-meta">{tr('status.nodes', { count: nodes.length })}</span>
        )}
        {valid !== null && collapsed.length > 0 && (
          <span className="dsh-jv-meta">{tr('status.collapsed', { count: collapsed.length })}</span>
        )}
        {valid !== null && view === 'tree' && (
          <button
            type="button"
            className="dsh-jv-icon-button"
            aria-label={tr('tree.inspector')}
            title={tr('tree.inspector')}
            aria-pressed={inspectorOpen}
            onClick={() => setInspectorOpen((open) => !open)}
          >
            <Icon name="panel" />
          </button>
        )}
      </div>

      {valid !== null && valid.warnings.length > 0 && (
        <div className="dsh-jv-warning" role="status">
          {valid.warnings.join(' ')}
        </div>
      )}

      <div className="dsh-jv-main">
        {view === 'tree'
          ? (
            <section
              id={`${tabsId}-panel-tree`}
              role="tabpanel"
              aria-labelledby={`${tabsId}-tab-tree`}
              className="dsh-jv-pane"
            >
              {valid !== null
                ? (
                  <TreeView
                    json={valid.json}
                    formatLabel={formatName}
                    inspect={valid.inspect}
                    t={tr}
                    onShowSource={showSource}
                    onReveal={reveal}
                    inspectorOpen={inspectorOpen}
                    onInspectorClose={() => setInspectorOpen(false)}
                  />
                )
                : problemText(analysis as Exclude<DocumentAnalysis, { kind: 'valid' }>, tr, reveal, showSource)}
            </section>
          )
          : view === 'graph'
          ? (
            <section
              id={`${tabsId}-panel-graph`}
              role="tabpanel"
              aria-labelledby={`${tabsId}-tab-graph`}
              className="dsh-jv-pane"
            >
              <div className="dsh-jv-graph" ref={graphHost}>
                {valid !== null
                  ? (
                    <GraphBoundary
                      resetKey={text}
                      title={tr('graph.failed.title')}
                      body={tr('graph.failed.body')}
                    >
                      <JSONCrack
                        key={text}
                        ref={graph}
                        json={valid.json}
                        theme={theme}
                        layoutDirection={direction}
                        className="dsh-jv-graph-canvas"
                        showControls={false}
                        showGrid={grid}
                        trackpadZoom={false}
                        centerOnLayout
                        maxRenderableNodes={LIMITS.nodes}
                        onParse={(data) => {
                          setNodes(data.nodes);
                          setGraphReady(true);
                          setGraphError(null);
                        }}
                        onParseError={(error: Error) => {
                          setGraphReady(true);
                          setGraphError(error?.message ?? String(error));
                        }}
                        onNodeClick={(node) => setSelected((previous) => previous?.id === node.id ? null : node)}
                        onCollapseChange={setCollapsed}
                        renderNodeLimitExceeded={(count) => (
                          <div className="dsh-jv-empty">
                            <strong>{tr('graph.tooLarge.title')}</strong>
                            <p>{tr('graph.tooLarge.body', { count })}</p>
                          </div>
                        )}
                      />
                    </GraphBoundary>
                  )
                  : problemText(analysis as Exclude<DocumentAnalysis, { kind: 'valid' }>, tr, reveal, showSource)}

                {(graphError !== null || graphSlow) && (
                  <div className="dsh-jv-graph-notice" role="status">
                    <span title={graphError ?? undefined}>
                      {graphError !== null ? tr('graph.failed.title') : tr('graph.slow')}
                    </span>
                    <button type="button" className="dsh-jv-button" onClick={showSource}>
                      {tr('view.source')}
                    </button>
                  </div>
                )}

                {valid !== null && (
                  <GraphTooltip container={graphHost} nodes={nodes} analysis={valid} t={tr} />
                )}

                {valid !== null && inspection !== null && selected !== null && (
                  <aside
                    ref={inspectorRef}
                    tabIndex={-1}
                    className="dsh-jv-inspector"
                    aria-label={tr('inspector.title')}
                  >
                    <div className="dsh-jv-inspector-header">
                      <span>{tr('inspector.title')}</span>
                      <button
                        type="button"
                        className="dsh-jv-icon-button"
                        aria-label={tr('inspector.close')}
                        title={tr('inspector.close')}
                        onClick={() => setSelected(null)}
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                    <div className="dsh-jv-inspector-body">
                      <span className="dsh-jv-type">{typeLabel(inspection.type, tr)}</span>
                      <code className="dsh-jv-inspector-path">{pathLabel(selected.path ?? [])}</code>
                      <span className="dsh-jv-inspector-meta">
                        {tr('inspector.location', { line: inspection.line, column: inspection.column })}
                      </span>
                      <button
                        type="button"
                        className="dsh-jv-button"
                        onClick={() => reveal(inspection.offset, inspection.length)}
                      >
                        {tr('inspector.reveal')}
                      </button>
                      <pre>{inspection.text || 'null'}</pre>
                    </div>
                  </aside>
                )}

                {valid !== null && (
                  <div className="dsh-jv-dock" role="toolbar" aria-label={tr('graph.label')}>
                    <button
                      type="button"
                      className="dsh-jv-icon-button"
                      aria-label={tr('action.focusRoot')}
                      title={tr('action.focusRoot')}
                      disabled={valid === null}
                      onClick={() => graph.current?.focusFirstNode()}
                    >
                      <Icon name="root" />
                    </button>
                    <button
                      type="button"
                      className="dsh-jv-icon-button"
                      aria-label={tr('action.fit')}
                      title={tr('action.fit')}
                      onClick={() => graph.current?.centerView()}
                    >
                      <Icon name="fit" />
                    </button>
                    <button
                      type="button"
                      className="dsh-jv-icon-button"
                      aria-label={tr('action.zoomOut')}
                      title={tr('action.zoomOut')}
                      onClick={() => graph.current?.zoomOut()}
                    >
                      <Icon name="minus" />
                    </button>
                    <button
                      type="button"
                      className="dsh-jv-icon-button"
                      aria-label={tr('action.zoomIn')}
                      title={tr('action.zoomIn')}
                      onClick={() => graph.current?.zoomIn()}
                    >
                      <Icon name="plus" />
                    </button>
                    <span className="dsh-jv-divider" aria-hidden="true" />
                    <select
                      className="dsh-jv-select"
                      aria-label={tr('action.layout')}
                      title={tr('action.layout')}
                      value={direction}
                      onChange={(event) => setDirection(event.target.value as LayoutDirection)}
                    >
                      <option value="RIGHT">{tr('layout.right')}</option>
                      <option value="DOWN">{tr('layout.down')}</option>
                      <option value="LEFT">{tr('layout.left')}</option>
                      <option value="UP">{tr('layout.up')}</option>
                    </select>
                    <button
                      type="button"
                      className="dsh-jv-icon-button"
                      aria-label={tr('action.collapse')}
                      title={tr('action.collapse')}
                      onClick={() => graph.current?.collapseAll()}
                    >
                      <Icon name="collapse" />
                    </button>
                    <button
                      type="button"
                      className="dsh-jv-icon-button"
                      aria-label={tr('action.expand')}
                      title={tr('action.expand')}
                      disabled={collapsed.length === 0}
                      onClick={() => graph.current?.expandAll()}
                    >
                      <Icon name="expand" />
                    </button>
                    <span className="dsh-jv-divider" aria-hidden="true" />
                    <button
                      type="button"
                      className="dsh-jv-icon-button"
                      aria-label={tr('action.grid')}
                      title={tr('action.grid')}
                      aria-pressed={grid}
                      onClick={() => setGrid((value) => !value)}
                    >
                      <Icon name="grid" />
                    </button>
                  </div>
                )}
              </div>
            </section>
          )
          : (
            <section
              id={`${tabsId}-panel-source`}
              role="tabpanel"
              aria-labelledby={`${tabsId}-tab-source`}
              className="dsh-jv-pane"
            >
              {text.length === 0
                ? <div className="dsh-jv-empty"><p>{tr('source.empty')}</p></div>
                : (props.renderFactorySlot && !codeFailed
                  ? (
                    <FallbackBoundary resetKey={text} fallback={fallbackSource}>
                      {props.renderFactorySlot('code.viewer', {
                        code: text,
                        path: codePath,
                        wrap,
                        partial: false,
                        scrollportRef: bindSourceScrollport,
                        onLoadFailure: onCodeLoadFailure,
                      }, { fallback: fallbackSource })}
                    </FallbackBoundary>
                  )
                  : fallbackSource)}
            </section>
          )}
      </div>
    </div>
  );
}
