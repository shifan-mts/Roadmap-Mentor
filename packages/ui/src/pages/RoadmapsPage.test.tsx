import type { AppApi } from '@rm/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createMockApi } from '../api/mock';
import { ToastProvider } from '../components/toast';
import { RoadmapsPage } from './RoadmapsPage';

const holder = vi.hoisted(() => ({ api: null as unknown as AppApi }));

vi.mock('../api', async () => {
  const { createMockApi: create } = await import('../api/mock');
  return {
    get api() {
      return holder.api ?? (holder.api = create({ latencyMs: 0, today: '2026-11-08' }));
    },
    usingMockApi: true,
  };
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <RoadmapsPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('RoadmapsPage import', () => {
  beforeEach(() => {
    holder.api = createMockApi({ latencyMs: 0, today: '2026-11-08' });
  });

  it('lists errors with line numbers and keeps import disabled', async () => {
    vi.spyOn(holder.api.roadmap, 'validate').mockResolvedValue({
      ok: true,
      data: {
        issues: [
          {
            line: 4,
            severity: 'error',
            code: 'DUPLICATE_TASK_KEY',
            message: 'Duplicate task key D01-T01',
          },
        ],
      },
    });

    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByLabelText('Roadmap Markdown'));
    await user.paste('# Plan\n- [ ] one');
    await user.click(screen.getByRole('button', { name: 'Validate' }));

    expect(await screen.findByText('Duplicate task key D01-T01')).toBeInTheDocument();
    expect(screen.getByText('Line 4')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Import roadmap/ })).toBeDisabled();
  });

  it('enables import after a clean validation', async () => {
    vi.spyOn(holder.api.roadmap, 'validate').mockResolvedValue({
      ok: true,
      data: {
        issues: [],
        summary: {
          id: 'test',
          title: 'Test plan',
          startDate: '2026-11-08',
          durationDays: 1,
          totalTasks: 1,
          archived: false,
        },
      },
    });
    const importSpy = vi.spyOn(holder.api.roadmap, 'import').mockResolvedValue({
      ok: true,
      data: {
        id: 'test',
        title: 'Test plan',
        startDate: '2026-11-08',
        durationDays: 1,
        totalTasks: 1,
        archived: false,
        addedTasks: 1,
        archivedTasks: 0,
      },
    });

    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByLabelText('Roadmap Markdown'));
    await user.paste('# Plan\n- [ ] one');
    await user.click(screen.getByRole('button', { name: 'Validate' }));
    await screen.findByText(/Ready to import/);

    const importButton = screen.getByRole('button', { name: /Import roadmap/ });
    expect(importButton).toBeEnabled();
    await user.click(importButton);

    expect(importSpy).toHaveBeenCalledWith('# Plan\n- [ ] one');
    expect(await screen.findByText(/Imported Test plan/)).toBeInTheDocument();
  });

  it('shows the saved shift amount after a user shifts the schedule', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Open' }));
    await user.click(screen.getByRole('button', { name: 'Shift schedule' }));

    const dialog = await screen.findByRole('dialog', { name: 'Shift schedule' });
    const fromDay = within(dialog).getByRole('spinbutton', { name: 'From day' });
    await user.clear(fromDay);
    await user.type(fromDay, '10');
    const input = within(dialog).getByRole('spinbutton', { name: 'Days to shift' });
    await user.clear(input);
    await user.type(input, '2');
    await user.click(within(dialog).getByRole('button', { name: 'Shift schedule' }));

    expect(await screen.findByText('Schedule changes')).toBeInTheDocument();
    expect(screen.getByText('Day 10 onward')).toBeInTheDocument();
    expect(screen.getByText('+2 days total')).toBeInTheDocument();
  });

  it('removes all shifts with the Remove all shifts button', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Open' }));
    await user.click(screen.getByRole('button', { name: 'Shift schedule' }));
    const dialog = await screen.findByRole('dialog', { name: 'Shift schedule' });
    await user.click(within(dialog).getByRole('button', { name: 'Shift schedule' }));

    await user.click(await screen.findByRole('button', { name: 'Remove all shifts' }));
    await waitFor(() => expect(screen.queryByText('Schedule changes')).not.toBeInTheDocument());
    expect(confirmSpy).toHaveBeenCalled();
    confirmSpy.mockRestore();
  });
});
