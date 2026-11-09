import { NotebookPen, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useJournalList, useSettings } from '../api/hooks';
import { JournalEditor, type JournalListItem } from '../components/journal/JournalEditor';
import { EmptyState, ErrorState, Loading, PageHeader } from '../components/states';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Field } from '../components/ui/label';
import { formatDate } from '../lib/dates';

export function JournalPage() {
  const navigate = useNavigate();
  const settings = useSettings();
  const roadmapId = settings.data?.activeRoadmapId;

  const [query, setQuery] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [editing, setEditing] = useState<JournalListItem | null>(null);

  const list = useJournalList(roadmapId, {
    query: query.trim() || undefined,
    from: from || undefined,
    to: to || undefined,
  });

  const filtered = Boolean(query.trim() || from || to);
  const entries: JournalListItem[] = list.data ?? [];

  if (settings.isPending) return <Loading label="Loading journal…" />;
  if (settings.isError) {
    return (
      <ErrorState
        message={settings.error instanceof Error ? settings.error.message : undefined}
        onRetry={() => void settings.refetch()}
      />
    );
  }
  if (!roadmapId) {
    return (
      <>
        <PageHeader title="Journal" />
        <EmptyState
          title="No active roadmap"
          description="Import a roadmap and log your first task to start a journal."
          action={<Button onClick={() => navigate('/roadmaps')}>Import a roadmap</Button>}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Journal" description="Every task log you have written, newest first." />

      <Card className="mb-6">
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px_160px_auto] sm:items-end">
            <Field label="Search logs" htmlFor="journal-search">
              <Input
                id="journal-search"
                type="search"
                value={query}
                placeholder="Search how it went or blockers"
                onChange={(event) => setQuery(event.target.value)}
              />
            </Field>
            <Field label="From date" htmlFor="journal-from">
              <Input
                id="journal-from"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </Field>
            <Field label="To date" htmlFor="journal-to">
              <Input
                id="journal-to"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </Field>
            <Button
              variant="ghost"
              disabled={!filtered}
              onClick={() => {
                setQuery('');
                setFrom('');
                setTo('');
              }}
            >
              <X aria-hidden="true" className="h-4 w-4" />
              Clear
            </Button>
          </div>
        </CardContent>
      </Card>

      {list.isPending ? <Loading label="Loading logs…" /> : null}
      {list.isError ? (
        <ErrorState
          message={list.error instanceof Error ? list.error.message : undefined}
          onRetry={() => void list.refetch()}
        />
      ) : null}

      {list.isSuccess && entries.length === 0 ? (
        <EmptyState
          title={filtered ? 'No matching logs' : 'No logs yet'}
          description={
            filtered
              ? 'Try a different search or a wider date range.'
              : 'Open Today and log a task after you finish it.'
          }
          action={
            filtered ? undefined : <Button onClick={() => navigate('/today')}>Go to today</Button>
          }
        />
      ) : null}

      <ul className="space-y-3">
        {entries.map((entry) => (
          <li key={`${entry.taskKey}-${entry.updatedAt}`}>
            <Card>
              <CardContent>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">{entry.title}</p>
                    <p className="mt-0.5 text-[11px] text-fg-muted">
                      {formatDate(entry.date)} · {entry.taskKey}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {typeof entry.difficulty === 'number' ? (
                      <Badge>Difficulty {entry.difficulty}/5</Badge>
                    ) : null}
                    {typeof entry.actualMin === 'number' ? (
                      <Badge variant="accent">{entry.actualMin} min</Badge>
                    ) : null}
                  </div>
                </div>

                {entry.howDone ? (
                  <p className="mt-3 text-xs">
                    <span className="font-semibold text-fg-muted">How: </span>
                    {entry.howDone}
                  </p>
                ) : null}
                {entry.blockers ? (
                  <p className="mt-1 text-xs">
                    <span className="font-semibold text-warning">Blockers: </span>
                    {entry.blockers}
                  </p>
                ) : null}

                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-2 -ml-3"
                  aria-label={`Edit log for ${entry.title}`}
                  onClick={() => setEditing(entry)}
                >
                  <NotebookPen aria-hidden="true" className="h-3.5 w-3.5" />
                  Edit log
                </Button>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>

      <JournalEditor entry={editing} roadmapId={roadmapId} onClose={() => setEditing(null)} />
    </>
  );
}
