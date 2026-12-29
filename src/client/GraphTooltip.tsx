import { useEffect, useId, useState, type RefObject } from 'react';
import type { NodeData } from 'jsoncrack-react';
import type { DocumentAnalysis, SourceValue } from './data/formats';
import { pathLabel } from './data/json';
import { typeLabel } from './type-label';

type Tooltip = { path: string; value: SourceValue; left: number; top: number };

export function GraphTooltip({
  container, nodes, analysis, t,
}: {
  container: RefObject<HTMLDivElement | null>;
  nodes: NodeData[];
  analysis: Extract<DocumentAnalysis, { kind: 'valid' }> | null;
  t: (key: string, params?: Record<string, string | number>) => string;
}) {
  const [tooltip, setTooltip] = useState<Tooltip | null>(null);
  const id = useId();
  useEffect(() => {
    if (!container.current) return;
    const root = container.current;
    const byId = new Map(nodes.map((node) => ['node-' + node.id, node]));
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: string | undefined;
    let described: Element | undefined;
    function hide() {
      clearTimeout(timer);
      current = undefined;
      described?.removeAttribute('aria-describedby');
      described = undefined;
      setTooltip(null);
    }
    function show(target: Element, y?: number) {
      if (!analysis) {
        hide();
        return;
      }
      const group = target.closest('g[id*="-node-"]');
      const object = group?.querySelector('foreignObject[data-id]');
      const node = object ? byId.get(object.getAttribute('data-id')!) : undefined;
      if (!node || !object) {
        hide();
        return;
      }
      const bounds = object.getBoundingClientRect();
      const index = y === undefined
        ? undefined
        : Math.min(node.text.length - 1, Math.max(0, Math.floor((y - bounds.top) / bounds.height * node.text.length)));
      const row = index === undefined ? undefined : node.text[index];
      const path = row?.key != null ? [...(node.path ?? []), row.key] : node.path ?? [];
      const value = analysis.inspect(path);
      if (!value) {
        hide();
        return;
      }
      const key = JSON.stringify(path);
      if (current === key) return;
      hide();
      current = key;
      const frame = root.getBoundingClientRect();
      const width = Math.min(300, frame.width - 24);
      const right = bounds.right - frame.left + 12;
      const left = Math.max(12, Math.min(
        right + width > frame.width - 12 ? bounds.left - frame.left - width - 12 : right,
        frame.width - width - 12,
      ));
      const top = Math.max(12, Math.min(bounds.top - frame.top, frame.height - 160));
      timer = setTimeout(() => {
        described = group?.querySelector(':scope > rect') ?? undefined;
        described?.setAttribute('aria-describedby', id);
        setTooltip({ path: pathLabel(path), value, left, top });
      }, 300);
    }
    function move(event: PointerEvent) {
      if (event.buttons) {
        hide();
        return;
      }
      show(event.target as Element, event.clientY);
    }
    function focus(event: FocusEvent) {
      show(event.target as Element);
    }
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape' && current !== undefined) {
        hide();
        event.preventDefault();
      }
    }
    function decorate() {
      for (const object of Array.from(root.querySelectorAll('foreignObject[data-id]'))) {
        const node = byId.get(object.getAttribute('data-id')!);
        const rect = object.parentElement?.querySelector(':scope > rect');
        if (node && rect) {
          rect.setAttribute('tabindex', '0');
          rect.setAttribute('aria-label', pathLabel(node.path));
        }
      }
    }
    hide();
    decorate();
    const observer = new MutationObserver(decorate);
    observer.observe(root, { childList: true, subtree: true });
    root.addEventListener('pointermove', move, true);
    root.addEventListener('focusin', focus);
    root.addEventListener('focusout', hide);
    root.addEventListener('pointerleave', hide);
    root.addEventListener('pointerdown', hide, true);
    root.addEventListener('wheel', hide, true);
    root.addEventListener('keydown', key);
    return () => {
      clearTimeout(timer);
      described?.removeAttribute('aria-describedby');
      observer.disconnect();
      root.removeEventListener('pointermove', move, true);
      root.removeEventListener('focusin', focus);
      root.removeEventListener('focusout', hide);
      root.removeEventListener('pointerleave', hide);
      root.removeEventListener('pointerdown', hide, true);
      root.removeEventListener('wheel', hide, true);
      root.removeEventListener('keydown', key);
    };
  }, [container, nodes, analysis, id]);

  if (!tooltip) return null;
  const text = tooltip.value.text;
  return (
    <div className="dsh-jv-node-tooltip" role="tooltip" id={id} style={{ left: tooltip.left, top: tooltip.top }}>
      <code>{tooltip.path}</code>
      <span>{typeLabel(tooltip.value.type, t)} · {t('inspector.location', { line: tooltip.value.line, column: tooltip.value.column })}</span>
      <pre>{text.length > 220 ? text.slice(0, 220) + '…' : text || 'null'}</pre>
    </div>
  );
}
