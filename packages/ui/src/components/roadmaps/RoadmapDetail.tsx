import { ArrowRight, CalendarClock, CalendarRange, CheckCircle2, ChevronLeft } from 'lucide-react';
import { useState } from 'react';

import { useClearShifts, useRoadmap, useRoadmapShifts } from '../../api/hooks';
import { useSetActiveRoadmap, useSettings } from '../../api/hooks/useSettings';
import {
  dayForDate,
  formatDate,
  formatShiftDays,
  nextDayForDate,
  scheduledDate,
  todayIso,
} from '../../lib/dates';
import { ErrorState, Loading, PageHeader } from '../states';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { ShiftScheduleDialog } from './ShiftScheduleDialog';
import { useToast } from '../toast';

interface RoadmapDetailProps {
  id: string;
  onBack: () => void;
}

export function RoadmapDetail({ id, onBack }: RoadmapDetailProps) {
  const roadmap = useRoadmap(id);
  const shifts = useRoadmapShifts(id);
  const clearShifts = useClearShifts();
  const settings = useSettings();
  const [shiftOpen, setShiftOpen] = useState(false);
  const setActiveRoadmap = useSetActiveRoadmap();
  const { toast } = useToast();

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
  const shiftHistory = shifts.data ?? [];
  const netShift = shiftHistory.reduce((total, shift) => total + shift.days, 0);
  const activeRoadmapId = settings.data?.activeRoadmapId;
  const isActive = activeRoadmapId === meta.id;
  const today = todayIso();
  const scheduledToday = dayForDate(meta, shiftHistory, today);
  const suggestedDay = scheduledToday ?? nextDayForDate(meta, shiftHistory, today) ?? 1;
  const currentDay = Math.min(Math.max(suggestedDay, 1), meta.durationDays);

  const handleSetActive = async () => {
    if (isActive) {
      await setActiveRoadmap.mutateAsync(undefined);
      toast('Roadmap unset as active', 'info');
    } else {
      await setActiveRoadmap.mutateAsync(meta.id);
      toast('Roadmap set as active', 'success');
    }
  };

  const handleClearShifts = async () => {
    const confirmed = window.confirm(
      'Remove all schedule shifts? Every affected day returns to its original date.',
    );
    if (!confirmed) return;

    try {
      await clearShifts.mutateAsync(meta.id);
      toast('All schedule shifts removed', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not remove shifts', 'error');
    }
  };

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
            <Button
              variant={isActive ? 'primary' : 'outline'}
              onClick={handleSetActive}
              disabled={setActiveRoadmap.isPending}
            >
              {isActive ? (
                <>
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                  Active
                </>
              ) : (
                <>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  Set as active
                </>
              )}
            </Button>
          </>
        }
      />

      {shiftHistory.length > 0 ? (
        <Card>
          <CardContent className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <CalendarClock aria-hidden="true" className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-semibold">Schedule changes</h2>
              <Badge variant="accent">{formatShiftDays(netShift)} total</Badge>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto"
                disabled={clearShifts.isPending}
                onClick={() => void handleClearShifts()}
              >
                {clearShifts.isPending ? 'Removing…' : 'Remove all shifts'}
              </Button>
            </div>
            <p className="text-xs text-fg-muted">
              Saved on this device. Positive values push later days forward; negative values pull
              them earlier.
            </p>
            {scheduledToday === null ? (
              <p className="text-xs text-fg-muted">
                {`No roadmap day is scheduled for today. Next scheduled day is Day ${currentDay} on ${formatDate(scheduledDate(meta, shiftHistory, currentDay))}.`}
              </p>
            ) : null}
            <ul className="space-y-1">
              {shiftHistory.map((shift, index) => (
                <li
                  key={`${shift.createdAt ?? 'shift'}-${index}`}
                  className="flex flex-wrap items-center gap-2 text-xs"
                >
                  <span className="font-medium">Day {shift.fromDay} onward</span>
                  <Badge variant={shift.days >= 0 ? 'success' : 'warning'}>
                    {formatShiftDays(shift.days)}
                  </Badge>
                  {shift.createdAt ? (
                    <span className="ml-auto text-fg-muted">
                      {formatDate(shift.createdAt.slice(0, 10))}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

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
                      {day.number === scheduledToday ? (
                        <Badge variant="success">Today</Badge>
                      ) : null}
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
        todayUnscheduled={scheduledToday === null}
        lastDay={meta.durationDays}
        onClose={() => setShiftOpen(false)}
      />
    </>
  );
}
