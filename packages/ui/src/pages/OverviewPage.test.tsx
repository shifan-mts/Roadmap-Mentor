import type { AppApi } from '@rm/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createMockApi } from '../api/mock';
import { OverviewPage } from './OverviewPage';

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

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <OverviewPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('OverviewPage', () => {
  beforeEach(() => {
    holder.api = createMockApi({ latencyMs: 0, today: '2026-11-08' });
  });

  it('shows progress metrics and labelled charts', async () => {
    renderPage();

    expect(await screen.findByText('Overall progress')).toBeInTheDocument();
    expect(screen.getByText('Streak')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /daily planned versus done/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /weekly completion percentage/i })).toBeInTheDocument();
    expect(screen.getByText('Latest mentor tip')).toBeInTheDocument();
  });

  it('shows an empty state when no roadmap is active', async () => {
    await holder.api.settings.patch({ activeRoadmapId: undefined });
    renderPage();

    expect(await screen.findByText('No active roadmap')).toBeInTheDocument();
  });
});
