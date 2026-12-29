/** Browser-persisted default view preference for the JSON/YAML preview. */
export type ViewMode = 'graph' | 'tree' | 'source';

const STORAGE_KEY = 'dsh.json-visualizer.default-view';
const DEFAULT_VIEW: ViewMode = 'tree';
const VIEW_MODES: readonly ViewMode[] = ['graph', 'tree', 'source'];

function isViewMode(value: unknown): value is ViewMode {
  return typeof value === 'string' && (VIEW_MODES as readonly string[]).includes(value);
}

function readStored(): ViewMode {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_VIEW;
    const stored = localStorage.getItem(STORAGE_KEY);
    return isViewMode(stored) ? stored : DEFAULT_VIEW;
  } catch {
    return DEFAULT_VIEW;
  }
}

let current: ViewMode = readStored();
const listeners = new Set<() => void>();

/** The view a preview starts with when it opens or has no manual choice yet. */
export function getDefaultView(): ViewMode {
  return current;
}

/** Persist and publish a new default view; the in-memory value still changes if storage is blocked. */
export function setDefaultView(view: ViewMode): void {
  if (!isViewMode(view) || view === current) return;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, view);
  } catch {
    // Storage can be unavailable or blocked; keep the in-memory choice for this page.
  }
  current = view;
  for (const listener of listeners) listener();
}

/** Observe default-view changes. */
export function subscribeDefaultView(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
