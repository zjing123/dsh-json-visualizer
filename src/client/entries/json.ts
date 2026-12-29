import { createFormatPlugin } from '../format-plugin';

const plugin = createFormatPlugin({
  format: 'json',
  id: 'dsh-json-visualizer',
  extensions: ['json', 'jsonc'],
  titleKey: 'viewer.jsonTitle',
  localeNamespace: 'dshJsonVisualizerJson',
  settingsPriority: 0,
});

export const inject = plugin.inject;
export const apply = plugin.apply;
