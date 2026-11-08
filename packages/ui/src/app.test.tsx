import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from './App';

describe('app shell', () => {
  it('renders the sidebar with all seven destinations', async () => {
    render(<App />);

    for (const label of [
      'Overview',
      'Today',
      'Roadmaps',
      'Journal',
      'Mentor',
      'History',
      'Settings',
    ]) {
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
    }
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
  });
});
