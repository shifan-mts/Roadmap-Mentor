import type { AppApi } from '@rm/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createMockApi } from '../api/mock';
import { ToastProvider } from '../components/toast';
import { HistoryPage } from './HistoryPage';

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
          <HistoryPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('HistoryPage', () => {
  beforeEach(() => {
    holder.api = createMockApi({ latencyMs: 0, today: '2026-11-08' });
  });

  it('renders the selected report and exports it in each format', async () => {
    const exportSpy = vi
      .spyOn(holder.api.reports, 'exportToFolder')
      .mockResolvedValue({ ok: true, data: { path: 'Roadmap Mentor/exports/report.md' } });

    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('# Day 10', { exact: false })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Export Markdown' }));
    expect(await screen.findByText(/Exported to Roadmap Mentor/)).toBeInTheDocument();
    expect(exportSpy).toHaveBeenCalledWith('fullstack-30', '2026-11-08', 'markdown');

    await user.click(screen.getByRole('button', { name: 'Export JSON' }));
    expect(exportSpy).toHaveBeenCalledWith('fullstack-30', '2026-11-08', 'json');
  });
});
