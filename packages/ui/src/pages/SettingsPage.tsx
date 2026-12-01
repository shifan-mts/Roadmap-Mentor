import type { AppSettings } from '@rm/contracts';
import { useEffect } from 'react';

import { useAppInfo, useSettings, useUpdateSettings } from '../api/hooks';
import { DataSection } from '../components/settings/DataSection';
import { PreferencesSection } from '../components/settings/PreferencesSection';
import { ProviderSection } from '../components/settings/ProviderSection';
import { ErrorState, Loading, PageHeader } from '../components/states';
import { useToast } from '../components/toast';
import { useTheme } from '../theme';

export function SettingsPage() {
  const settings = useSettings();
  const info = useAppInfo();
  const update = useUpdateSettings();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();

  // Settings on disk win over the locally cached theme, so a fresh install or
  // a theme set elsewhere applies as soon as the page loads.
  const storedTheme = settings.data?.theme;
  useEffect(() => {
    if (storedTheme && storedTheme !== theme) setTheme(storedTheme);
  }, [storedTheme, theme, setTheme]);

  function commit(patch: Partial<AppSettings>) {
    update.mutate(patch, {
      onError: (error) =>
        toast(error instanceof Error ? error.message : 'Could not save settings', 'error'),
    });
  }

  function changeTheme(next: AppSettings['theme']) {
    setTheme(next);
    commit({ theme: next });
  }

  const secretAvailable = info.data?.secretStoreAvailable ?? false;

  return (
    <>
      <PageHeader
        title="Settings"
        description="Providers, reminders and where your data lives. Changes save automatically."
      />
      {settings.isPending ? <Loading label="Loading settings…" /> : null}
      {settings.isError ? (
        <ErrorState
          message={settings.error instanceof Error ? settings.error.message : undefined}
          onRetry={() => void settings.refetch()}
        />
      ) : null}
      {settings.data ? (
        <div className="flex flex-col gap-4">
          <ProviderSection
            settings={settings.data}
            secretAvailable={secretAvailable}
            commit={commit}
          />
          <PreferencesSection
            settings={settings.data}
            commit={commit}
            onThemeChange={changeTheme}
          />
          <DataSection />
        </div>
      ) : null}
    </>
  );
}
