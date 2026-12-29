import graphCss from 'jsoncrack-react/style.css';
import ownCss from './visualizer.css';
import { en, zh } from './locales';
import { SettingsPage } from './SettingsPage';
import { Visualizer } from './Visualizer';

/** Bundle package name used as the configuration-page key on the Plugins page. */
const BUNDLE_NAME = 'dsh-json-visualizer';

export type FormatPluginOptions = {
  format: 'json' | 'yaml';
  /** Preview definition id and `sidebar.right.tab.document` slot key. */
  id: string;
  /** File extensions owned by this component. */
  extensions: readonly string[];
  /** Locale key for the viewer menu title. */
  titleKey: string;
  /** Locale namespace, unique per component so both can be enabled together. */
  localeNamespace: string;
  /** Lower priority wins when this component's settings page competes with another component's. */
  settingsPriority: number;
};

/**
 * Build one format component's Client plugin: its locale dictionary, styles,
 * document preview definition and body, and its share of the bundle settings page.
 */
export function createFormatPlugin(options: FormatPluginOptions) {
  const NS = options.localeNamespace;
  const inject = ['slots', 'locale', 'documentPreviews', 'theme'];
  function apply(ctx: any): void {
    ctx.effect(() => ctx.locale.register(NS, { zh, en }), `json visualizer (${options.format}): locale`);
    ctx.effect(() => {
      const style = document.createElement('style');
      style.dataset.plugin = `dsh-json-visualizer-${options.format}`;
      style.dataset.pluginCss = `dsh-json-visualizer-${options.format}`;
      style.textContent = `${graphCss}\n${ownCss}`;
      document.head.appendChild(style);
      return () => style.remove();
    }, `json visualizer (${options.format}): styles`);

    const t = ctx.locale.bind(NS);
    ctx.effect(() => ctx.documentPreviews.register({
      id: options.id,
      extensions: [...options.extensions],
      priority: 'extension',
      title: () => t(options.titleKey),
      loading: 'bytes-complete',
      wrap: true,
    }), `json visualizer (${options.format}): preview definition`);

    ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
      name: 'sidebar.right.tab.document',
      key: options.id,
      locale: NS,
    }, Visualizer)), `json visualizer (${options.format}): preview body`);

    // Each component contributes the same bundle-level settings page. Distinct
    // priorities let both registrations coexist; the lowest live priority renders.
    ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
      name: 'plugins.bundle.config',
      key: BUNDLE_NAME,
      priority: options.settingsPriority,
      locale: NS,
    }, SettingsPage)), `json visualizer (${options.format}): bundle settings page`);
  }
  return { inject, apply };
}
