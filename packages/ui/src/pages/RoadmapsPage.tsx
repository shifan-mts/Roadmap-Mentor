import { Archive, ArrowRight, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { useArchiveRoadmap, useDeleteRoadmap, useRoadmaps } from '../api/hooks';
import { ImportPanel } from '../components/roadmaps/ImportPanel';
import { RoadmapDetail } from '../components/roadmaps/RoadmapDetail';
import { EmptyState, ErrorState, Loading, PageHeader } from '../components/states';
import { useToast } from '../components/toast';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { formatDate } from '../lib/dates';

export function RoadmapsPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (selectedId) {
    return <RoadmapDetail id={selectedId} onBack={() => setSelectedId(null)} />;
  }

  return <RoadmapsList onOpen={setSelectedId} />;
}

function RoadmapsList({ onOpen }: { onOpen: (id: string) => void }) {
  const { toast } = useToast();
  const roadmaps = useRoadmaps();
  const archive = useArchiveRoadmap();
  const remove = useDeleteRoadmap();

  return (
    <>
      <PageHeader
        title="Roadmaps"
        description="Import a Markdown plan, review its days, or shift the schedule when life happens."
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <ImportPanel />

        <Card>
          <CardHeader>
            <CardTitle>Your roadmaps</CardTitle>
            {roadmaps.data ? <Badge>{roadmaps.data.length}</Badge> : null}
          </CardHeader>
          <CardContent>
            {roadmaps.isPending ? <Loading label="Loading roadmaps…" /> : null}
            {roadmaps.isError ? (
              <ErrorState
                message={roadmaps.error instanceof Error ? roadmaps.error.message : undefined}
                onRetry={() => void roadmaps.refetch()}
              />
            ) : null}
            {roadmaps.data?.length === 0 ? (
              <EmptyState
                title="No roadmaps yet"
                description="Paste a Markdown roadmap on the left to get started."
              />
            ) : null}

            <ul className="space-y-2">
              {roadmaps.data?.map((roadmap) => (
                <li key={roadmap.id} className="rounded-card border border-border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{roadmap.title}</p>
                      <p className="mt-0.5 text-[11px] text-fg-muted">
                        {formatDate(roadmap.startDate)} · {roadmap.durationDays} days ·{' '}
                        {roadmap.totalTasks} tasks
                      </p>
                    </div>
                    {roadmap.archived ? <Badge variant="warning">Archived</Badge> : null}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Button variant="ghost" size="sm" onClick={() => onOpen(roadmap.id)}>
                      Open
                      <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                    </Button>
                    {!roadmap.archived ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={archive.isPending}
                        onClick={() => {
                          archive.mutate(roadmap.id, {
                            onSuccess: () => toast('Roadmap archived', 'success'),
                            onError: (error) =>
                              toast(
                                error instanceof Error ? error.message : 'Could not archive',
                                'error',
                              ),
                          });
                        }}
                      >
                        <Archive aria-hidden="true" className="h-3.5 w-3.5" />
                        Archive
                      </Button>
                    ) : null}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={remove.isPending}
                      onClick={() => {
                        const confirmed = window.confirm(
                          `Delete "${roadmap.title}" and all of its tasks, logs, reports and feedback? This cannot be undone.`,
                        );
                        if (!confirmed) return;
                        remove.mutate(roadmap.id, {
                          onSuccess: () => toast('Roadmap deleted', 'success'),
                          onError: (error) =>
                            toast(
                              error instanceof Error ? error.message : 'Could not delete',
                              'error',
                            ),
                        });
                      }}
                    >
                      <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
