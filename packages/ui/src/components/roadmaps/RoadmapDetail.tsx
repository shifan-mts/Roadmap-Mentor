import { ChevronLeft, CalendarRange } from 'lucide-react';
import { useState } from 'react';

import { useRoadmap } from '../../api/hooks';
import { diffDays, formatDate, todayIso } from '../../lib/dates';
import { ErrorState, Loading, PageHeader } from '../states';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { ShiftScheduleDialog } from './ShiftScheduleDialog';

interface RoadmapDetailProps {
  id: string;
  onBack: () => void;
}

export function RoadmapDetail({ id, onBack }: RoadmapDetailProps) {
  const roadmap = useRoadmap(id);
  const [shiftOpen, setShiftOpen] = useState(false);

  if (roadmap.isPending) return <Loading label="Loading roadmap…" />;
  if (roadmap.isError) {
    return (
      <ErrorState
        message={roadmap.error instanceof Error ? roadmap.error.message : undefined}
        onRetry={() => void roadmap.refetch()}
      />
    );
  }

  const { meta, days } = roadmap.data;
  const rawDay = diffDays(meta.startDate, todayIso()) + 1;
  const currentDay = Math.min(Math.max(rawDay, 1), meta.durationDays);

  return (
    <>
      <PageHeader
        title={meta.title}
        description={`${meta.description ?? ''} Starts ${formatDate(meta.startDate)} · ${meta.durationDays} days · v${meta.version}`}
        actions={
          <>
            <Button variant="ghost" onClick={onBack}>
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              All roadmaps
            </Button>
            <Button variant="outline" onClick={() => setShiftOpen(true)}>
              <CalendarRange aria-hidden="true" className="h-4 w-4" />
              Shift schedule
            </Button>
          </>
        }
      />

      <Card>
        <CardContent>
          <ul className="divide-y divide-border">
            {days.map((day) => {
              const milestone = meta.milestones.find((item) => item.day === day.number);
              return (
                <li key={day.number} className="py-2">
                  <details>
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 rounded-card px-2 py-1 text-sm font-medium hover:bg-surface-muted">
                      <span>
                        Day {day.number} · {day.title}
                      </span>
                      {milestone ? <Badge variant="accent">Milestone</Badge> : null}
                      {day.number === currentDay ? <Badge variant="success">Today</Badge> : null}
                      <span className="ml-auto text-[11px] font-normal text-fg-muted">
                        {day.tasks.length} tasks
                      </span>
                    </summary>
                    <div className="space-y-2 px-2 pb-2 pt-3">
                      {day.objectives ? (
                        <p className="text-xs text-fg-muted">{day.objectives}</p>
                      ) : null}
                      <ul className="space-y-1">
                        {day.tasks.map((task) => (
                          <li key={task.key} className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono text-[10px] text-fg-muted">{task.key}</span>
                            <span>{task.title}</span>
                            {typeof task.estimateMin === 'number' ? (
                              <Badge>{task.estimateMin} min</Badge>
                            ) : null}
                            <Badge variant="outline">{task.type}</Badge>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      <ShiftScheduleDialog
        open={shiftOpen}
        roadmapId={meta.id}
        currentDay={currentDay}
        lastDay={meta.durationDays}
        onClose={() => setShiftOpen(false)}
      />
    </>
  );
}
