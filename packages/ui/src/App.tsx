import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HashRouter, Route, Routes } from 'react-router-dom';

import { AppShell } from './components/layout/AppShell';
import { ToastProvider } from './components/toast';
import { HistoryPage } from './pages/HistoryPage';
import { JournalPage } from './pages/JournalPage';
import { MentorPage } from './pages/MentorPage';
import { OverviewPage } from './pages/OverviewPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { RoadmapsPage } from './pages/RoadmapsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TodayPage } from './pages/TodayPage';
import { ThemeProvider } from './theme';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <HashRouter>
            <AppShell>
              <Routes>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/today" element={<TodayPage />} />
                <Route path="/roadmaps" element={<RoadmapsPage />} />
                <Route path="/journal" element={<JournalPage />} />
                <Route path="/mentor" element={<MentorPage />} />
                <Route path="/history" element={<HistoryPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<PlaceholderPage title="Not found" />} />
              </Routes>
            </AppShell>
          </HashRouter>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
