import type { AppApi } from '@rm/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createMockApi } from '../api/mock';
import { ToastProvider } from '../components/toast';
import { JournalPage } from './JournalPage';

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
          <JournalPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('JournalPage', () => {
  beforeEach(() => {
    holder.api = createMockApi({ latencyMs: 0, today: '2026-11-08' });
  });

  it('filters the log list by the search query', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(
      await screen.findByText('Study notes: Functions, scope and closures'),
    ).toBeInTheDocument();
    expect(screen.getByText('Exercises: Async JavaScript and promises')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search logs'), 'cors');

    await waitFor(() =>
      expect(
        screen.queryByText('Study notes: Functions, scope and closures'),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Exercises: Async JavaScript and promises')).toBeInTheDocument();
  });
});
