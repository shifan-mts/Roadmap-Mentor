import type { AppApi, MentorFeedback } from '@rm/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createMockApi } from '../api/mock';
import { ToastProvider } from '../components/toast';
import { MentorPage } from './MentorPage';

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

const feedback: MentorFeedback = {
  v: 1,
  id: 1,
  roadmapId: 'fullstack-30',
  date: '2026-11-08',
  summary: 'You finished the notes but not the project.',
  wins: ['Finished the study notes'],
  gaps: ['The quiz project is untouched'],
  advice: [
    { text: 'Read the fetch documentation.', basis: 'source', sourceIds: ['S1'] },
    { text: 'Timebox the next session.', basis: 'interpretation', sourceIds: [] },
  ],
  tomorrow: {
    focus: 'Ship the quiz',
    adjustments: [
      {
        id: 'a1',
        text: 'Split the quiz into two sessions.',
        kind: 'reduce_scope',
        status: 'proposed',
      },
    ],
  },
  memoryUpdate: 'Needs smaller scopes.',
  sources: [
    {
      id: 'S1',
      url: 'https://example.com/a',
      title: 'Example source',
      site: 'stackoverflow',
      excerpt: 'An excerpt',
      score: 10,
      createdAt: '2026-01-01',
    },
  ],
  provider: 'ollama',
  model: 'llama3.1:8b',
  promptVersion: 'v1',
  degraded: 'no_sources',
  createdAt: '2026-11-08T12:00:00.000Z',
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <MentorPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('MentorPage', () => {
  beforeEach(() => {
    holder.api = createMockApi({ latencyMs: 0, today: '2026-11-08' });
    vi.spyOn(holder.api.mentor, 'get').mockResolvedValue({ ok: true, data: feedback });
  });

  it('marks source and interpretation advice and shows the degraded badge', async () => {
    renderPage();

    expect(
      await screen.findByText('You finished the notes but not the project.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Source')).toBeInTheDocument();
    expect(screen.getByText('Interpretation')).toBeInTheDocument();
    expect(screen.getByText(/No external evidence/i)).toBeInTheDocument();
  });

  it('calls decide for accept/reject and opens sources externally', async () => {
    const decide = vi
      .spyOn(holder.api.mentor, 'decide')
      .mockResolvedValue({ ok: true, data: undefined });
    const openExternal = vi
      .spyOn(holder.api.system, 'openExternal')
      .mockResolvedValue({ ok: true, data: undefined });

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Accept' }));
    expect(decide).toHaveBeenCalledWith('a1', 'accepted');

    await user.click(screen.getByRole('button', { name: 'Reject' }));
    expect(decide).toHaveBeenCalledWith('a1', 'rejected');

    await user.click(screen.getByRole('button', { name: /Example source/ }));
    expect(openExternal).toHaveBeenCalledWith('https://example.com/a');
  });
});
