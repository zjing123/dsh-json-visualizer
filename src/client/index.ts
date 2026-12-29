import graphCss from 'jsoncrack-react/style.css';
import ownCss from './visualizer.css';
import { en, zh } from './locales';
import { SettingsPage } from './SettingsPage';
import { Visualizer } from './Visualizer';

export const inject = ['slots', 'locale', 'documentPreviews', 'theme'];

const NS = 'dshJsonVisualizer';
const ID = 'dsh-json-visualizer/document';

/**
 * Register the read-only JSON/JSONC/YAML renderer in the right Sidebar's document preview.
 * @param ctx - owning client plugin context.
 */
export function apply(ctx: any): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'json visualizer: locale');
  ctx.effect(() => {
    const style = document.createElement('style');
    style.dataset.plugin = 'dsh-json-visualizer';
    style.dataset.pluginCss = 'dsh-json-visualizer';
    style.textContent = `${graphCss}\n${ownCss}`;
    document.head.appendChild(style);
    return () => style.remove();
  }, 'json visualizer: styles');

  const t = ctx.locale.bind(NS);
  ctx.effect(() => ctx.documentPreviews.register({
    id: ID,
    extensions: ['json', 'jsonc', 'yaml', 'yml'],
    priority: 'extension',
    title: () => t('viewer.title'),
    loading: 'bytes-complete',
    wrap: true,
  }), 'json visualizer: preview definition');

  ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
    name: 'sidebar.right.tab.document',
    key: ID,
    locale: NS,
  }, Visualizer)), 'json visualizer: preview body');

  ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
    name: 'plugins.bundle.config',
    key: 'dsh-json-visualizer',
    locale: NS,
  }, SettingsPage)), 'json visualizer: bundle settings page');
}
