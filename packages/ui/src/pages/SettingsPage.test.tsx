import type { AppApi, AppSettings } from '@rm/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createMockApi } from '../api/mock';
import { ToastProvider } from '../components/toast';
import { ThemeProvider } from '../theme';
import { SettingsPage } from './SettingsPage';

const holder = vi.hoisted(() => ({ api: null as unknown as AppApi }));

vi.mock('../api', async () => {
  const { createMockApi: create } = await import('../api/mock');
  return {
    get api() {
      return holder.api ?? (holder.api = create({ latencyMs: 0, today: '2026-11-08' }));
    },
    usingMockApi: true,
    createMockApi: create,
  };
});

const STORED_KEY = 'sk-test-should-never-render';

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ToastProvider>
          <SettingsPage />
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

async function configureCloudProvider() {
  const api = createMockApi({ latencyMs: 0, today: '2026-11-08' });
  await api.settings.patch({ provider: 'gemini', models: { gemini: 'gemini-2.0-flash' } });
  await api.settings.setApiKey('gemini', STORED_KEY);
  holder.api = api;
  return api;
}

describe('SettingsPage', () => {
  beforeEach(() => {
    holder.api = createMockApi({ latencyMs: 0, today: '2026-11-08' });
  });

  it('never displays a stored API key and clears the draft after saving', async () => {
    const user = userEvent.setup();
    await configureCloudProvider();
    renderPage();

    const keyInput = await screen.findByLabelText('gemini API key');
    expect(keyInput).toHaveAttribute('type', 'password');
    expect(keyInput).toHaveValue('');
    expect(document.body.textContent).not.toContain(STORED_KEY);
    expect(screen.getByText('Key saved')).toBeInTheDocument();

    await user.type(keyInput, 'sk-new-key');
    await user.click(screen.getByRole('button', { name: 'Save key' }));

    await waitFor(() => expect(keyInput).toHaveValue(''));
    expect(await screen.findByText('API key saved')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('sk-new-key');
  });

  it('patches settings with AppSettings-shaped values', async () => {
    const user = userEvent.setup();
    const api = createMockApi({ latencyMs: 0, today: '2026-11-08' });
    holder.api = api;
    const patchSpy = vi.spyOn(api.settings, 'patch');
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Dark' }));
    await waitFor(() => expect(patchSpy).toHaveBeenCalled());
    expect(patchSpy).toHaveBeenLastCalledWith({ theme: 'dark' });

    await user.click(screen.getByRole('switch', { name: /daily reminder/i }));
    await waitFor(() => expect(patchSpy).toHaveBeenCalledTimes(2));

    const allowed: (keyof AppSettings)[] = [
      'activeRoadmapId',
      'provider',
      'models',
      'ollamaUrl',
      'reminder',
      'research',
      'theme',
      'autostart',
      'hideToTrayOnClose',
      'confirmBeforeCloudSend',
    ];
    for (const call of patchSpy.mock.calls) {
      for (const key of Object.keys(call[0])) {
        expect(allowed).toContain(key as keyof AppSettings);
      }
    }
    expect(patchSpy.mock.calls[1][0]).toEqual({
      reminder: { enabled: false, time: '19:00', eveningCheck: true, eveningTime: '21:30' },
    });
  });
});
