/** Browser-persisted default view preference for the JSON/YAML previews. */
export type ViewMode = 'graph' | 'tree' | 'source';

const STORAGE_KEY = 'dsh.json-visualizer.default-view';
const CHANGE_EVENT = 'dsh-json-visualizer:default-view';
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
let listening = false;

function notify(): void {
  for (const listener of listeners) listener();
}

function accept(view: unknown): void {
  if (!isViewMode(view) || view === current) return;
  current = view;
  notify();
}

function ensureWindowListener(): void {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  // Each format component ships its own copy of this module; the window event
  // keeps their in-memory values in step without importing another bundle.
  window.addEventListener(CHANGE_EVENT, (event) => {
    accept((event as CustomEvent<unknown>).detail);
  });
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) accept(event.newValue);
  });
}

/** The view a preview starts with when it opens or has no manual choice yet. */
export function getDefaultView(): ViewMode {
  ensureWindowListener();
  return current;
}

/** Persist and publish a new default view; the in-memory value still changes if storage is blocked. */
export function setDefaultView(view: ViewMode): void {
  if (!isViewMode(view) || view === current) return;
  current = view;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, view);
  } catch {
    // Storage can be unavailable or blocked; keep the in-memory choice for this page.
  }
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: view }));
    }
  } catch {
    // An environment without CustomEvent still keeps this module's value current.
  }
  notify();
}

/** Observe default-view changes. */
export function subscribeDefaultView(listener: () => void): () => void {
  ensureWindowListener();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
