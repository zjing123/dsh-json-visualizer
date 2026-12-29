import { useId, useSyncExternalStore } from 'react';
import type { Translate } from './data/json';
import {
  getDefaultView, setDefaultView, subscribeDefaultView, type ViewMode,
} from './preferences';

const VIEW_MODES: readonly ViewMode[] = ['graph', 'tree', 'source'];

export type SettingsPageProps = {
  t: Translate;
  view?: 'summary' | 'page';
};

/**
 * Bundle configuration page on the DSH Plugins page. The default view is a browser
 * preference, so the choice persists in this browser through localStorage.
 */
export function SettingsPage({ t, view }: SettingsPageProps) {
  const current = useSyncExternalStore(subscribeDefaultView, getDefaultView, getDefaultView);
  const name = useId();

  if (view === 'summary') {
    return (
      <span className="dsh-jv-settings-summary">
        {t('settings.summary', { view: t('view.' + current) })}
      </span>
    );
  }

  const labelId = `${name}-label`;
  return (
    <section className="dsh-jv-settings" aria-labelledby={labelId}>
      <div className="dsh-jv-settings-copy">
        <span className="dsh-jv-settings-label" id={labelId}>{t('settings.defaultView')}</span>
        <span className="dsh-jv-settings-hint">{t('settings.defaultViewHint')}</span>
      </div>
      <div className="dsh-jv-settings-options" role="radiogroup" aria-labelledby={labelId}>
        {VIEW_MODES.map((mode) => (
          <label key={mode} className="dsh-jv-settings-option">
            <input
              type="radio"
              name={`${name}-view`}
              value={mode}
              checked={current === mode}
              onChange={() => setDefaultView(mode)}
            />
            <span>{t('view.' + mode)}</span>
          </label>
        ))}
      </div>
    </section>
  );
}
