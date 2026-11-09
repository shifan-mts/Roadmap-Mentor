import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastProvider } from '../components/toast';
import { TodayPage } from './TodayPage';

vi.mock('../api', async () => {
  const { createMockApi } = await import('../api/mock');
  return {
    api: createMockApi({ latencyMs: 0, today: '2026-11-08' }),
    usingMockApi: true,
  };
});

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <TodayPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('TodayPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ticks a task off and shows it as done', async () => {
    const user = userEvent.setup();
    renderPage();

    const checkbox = await screen.findByRole('checkbox', {
      name: /Mark Exercises: Project: interactive quiz as done/i,
    });
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);
    await waitFor(() => expect(checkbox).toBeChecked());
  });

  it('saves a task log and shows the logged indicator', async () => {
    const user = userEvent.setup();
    renderPage();

    const title = await screen.findByText('Study notes: Project: interactive quiz');
    const row = title.closest('li');
    if (!row) throw new Error('task row not found');
    await user.click(within(row).getByRole('button', { name: 'Log' }));

    await user.type(await screen.findByLabelText('How did it go?'), 'Read the fetch docs twice.');
    await user.click(screen.getByRole('button', { name: '4' }));
    await user.type(screen.getByLabelText('Actual minutes'), '50');
    await user.click(screen.getByRole('button', { name: 'Save log' }));

    await waitFor(() => expect(within(row).getByText('Logged')).toBeInTheDocument());
  });
});
