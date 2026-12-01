import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from '../api';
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

  it('shows the shift applied to the current day', async () => {
    const spy = vi.spyOn(api.roadmap, 'shifts').mockResolvedValue({
      ok: true,
      data: [{ fromDay: 10, days: 2 }],
    });
    renderPage();

    const banner = await screen.findByText(/Schedule adjusted by/);
    expect(banner).toHaveTextContent('+2 days');
    spy.mockRestore();
  });

  it('shows the total shift when no roadmap day is scheduled today', async () => {
    const shiftSpy = vi.spyOn(api.roadmap, 'shifts').mockResolvedValue({
      ok: true,
      data: [{ fromDay: 20, days: 2 }],
    });
    const todaySpy = vi.spyOn(api.tasks, 'today').mockResolvedValue({
      ok: true,
      data: {
        date: '2026-11-30',
        roadmapId: 'ai-engineering-30-day-roadmap',
        dayNumber: null,
        resources: [],
        tasks: [],
        overdue: [],
      },
    });
    renderPage();

    expect(await screen.findByText('No roadmap day is scheduled for today.')).toBeInTheDocument();
    expect(await screen.findByText(/Schedule adjusted by/)).toHaveTextContent('+2 days');
    shiftSpy.mockRestore();
    todaySpy.mockRestore();
  });
});
