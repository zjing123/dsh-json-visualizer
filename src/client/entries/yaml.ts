import { createFormatPlugin } from '../format-plugin';

const plugin = createFormatPlugin({
  format: 'yaml',
  id: 'dsh-yaml-visualizer',
  extensions: ['yaml', 'yml'],
  titleKey: 'viewer.yamlTitle',
  localeNamespace: 'dshJsonVisualizerYaml',
  settingsPriority: 1,
});

export const inject = plugin.inject;
export const apply = plugin.apply;
