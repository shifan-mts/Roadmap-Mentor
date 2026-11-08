import type { TaskStatus, TaskView } from '@rm/contracts';
import { CalendarClock, ExternalLink, Flag } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  useOpenExternal,
  useRenderReport,
  useSetTaskStatus,
  useSettings,
  useToday,
} from '../api/hooks';
import { ReportDialog } from '../components/reports/ReportDialog';
import { EmptyState, ErrorState, Loading, PageHeader } from '../components/states';
import { LogDrawer } from '../components/tasks/LogDrawer';
import { TaskRow } from '../components/tasks/TaskRow';
import { useToast } from '../components/toast';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { formatDateLong } from '../lib/dates';

export function TodayPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const settings = useSettings();
  const roadmapId = settings.data?.activeRoadmapId;
  const today = useToday(roadmapId);
  const setStatus = useSetTaskStatus(roadmapId);
  const renderReport = useRenderReport(roadmapId);
  const openExternal = useOpenExternal();

  const [logTask, setLogTask] = useState<TaskView | null>(null);
  const [report, setReport] = useState<{ date: string; markdown: string } | null>(null);

  const view = today.data;
  const doneCount = view?.tasks.filter((task) => task.status === 'done').length ?? 0;
  const planned = view?.tasks.length ?? 0;
  const pct = planned === 0 ? 0 : Math.round((doneCount / planned) * 100);

  function changeStatus(task: TaskView, status: TaskStatus) {
    if (!roadmapId) return;
    setStatus.mutate(
      { taskKey: task.key, status },
      {
        onError: (error) =>
          toast(error instanceof Error ? error.message : 'Could not update the task', 'error'),
      },
    );
  }

  async function buildReport() {
    if (!view) return;
    try {
      const markdown = await renderReport.mutateAsync({ date: view.date, format: 'markdown' });
      setReport({ date: view.date, markdown });
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not build the report', 'error');
    }
  }

  return (
    <>
      <PageHeader
        title={view ? formatDateLong(view.date) : 'Today'}
        description={
          view?.dayTitle
            ? `Day ${view.dayNumber} · ${view.dayTitle}`
            : 'No roadmap day is scheduled for today.'
        }
        actions={
          <Button onClick={buildReport} disabled={!view || renderReport.isPending}>
            <CalendarClock aria-hidden="true" className="h-4 w-4" />
            {renderReport.isPending ? 'Building…' : "Build today's report"}
          </Button>
        }
      />

      {settings.isPending ? <Loading label="Loading your roadmap…" /> : null}

      {settings.isError ? (
        <ErrorState
          message={settings.error instanceof Error ? settings.error.message : undefined}
          onRetry={() => void settings.refetch()}
        />
      ) : null}

      {!settings.isPending && !settings.isError && !roadmapId ? (
        <EmptyState
          title="No active roadmap"
          description="Import a Markdown roadmap to start ticking off days."
          action={<Button onClick={() => navigate('/roadmaps')}>Import a roadmap</Button>}
        />
      ) : null}

      {roadmapId && today.isPending ? <Loading label="Loading today…" /> : null}

      {today.isError ? (
        <ErrorState
          message={today.error instanceof Error ? today.error.message : undefined}
          onRetry={() => void today.refetch()}
        />
      ) : null}

      {view ? (
        <div className="space-y-6">
          {view.milestone ? (
            <div className="flex items-center gap-2 rounded-card border border-accent/30 bg-accent/5 px-4 py-3 text-sm">
              <Flag aria-hidden="true" className="h-4 w-4 text-accent" />
              <span>
                Milestone reached today: <strong>{view.milestone}</strong>
              </span>
            </div>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Today&apos;s checklist</CardTitle>
                  <Badge variant={pct === 100 ? 'success' : 'neutral'}>
                    {doneCount}/{planned} done · {pct}%
                  </Badge>
                </CardHeader>
                <CardContent>
                  <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className="h-full rounded-full bg-accent transition-[width]"
                      style={{ width: `${pct}%` }}
                      role="progressbar"
                      aria-label="Today's completion"
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    />
                  </div>
                  {view.tasks.length === 0 ? (
                    <EmptyState
                      title="Nothing scheduled today"
                      description="Use the time to review, or add a custom task from your roadmap."
                    />
                  ) : (
                    <ul className="space-y-2">
                      {view.tasks.map((task) => (
                        <TaskRow
                          key={task.key}
                          task={task}
                          busy={setStatus.isPending && setStatus.variables?.taskKey === task.key}
                          onStatus={(status) => changeStatus(task, status)}
                          onOpenLog={() => setLogTask(task)}
                        />
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              {view.overdue.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Overdue</CardTitle>
                    <Badge variant="warning">{view.overdue.length} pending</Badge>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      {view.overdue.map((task) => (
                        <TaskRow
                          key={task.key}
                          task={task}
                          showDate
                          busy={setStatus.isPending && setStatus.variables?.taskKey === task.key}
                          onStatus={(status) => changeStatus(task, status)}
                          onOpenLog={() => setLogTask(task)}
                        />
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : null}
            </div>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Day focus</CardTitle>
                </CardHeader>
                <CardContent>
                  {view.objectives ? (
                    <div>
                      <h3 className="text-xs font-semibold text-fg-muted">Objectives</h3>
                      <p className="mt-1 text-xs">{view.objectives}</p>
                    </div>
                  ) : null}
                  {view.completionCriteria ? (
                    <div>
                      <h3 className="text-xs font-semibold text-fg-muted">Done when</h3>
                      <p className="mt-1 text-xs">{view.completionCriteria}</p>
                    </div>
                  ) : null}
                  {view.resources.length > 0 ? (
                    <div>
                      <h3 className="text-xs font-semibold text-fg-muted">Resources</h3>
                      <ul className="mt-1 space-y-1">
                        {view.resources.map((url) => (
                          <li key={url}>
                            <button
                              type="button"
                              className="flex w-full items-start gap-1 text-left text-xs text-accent hover:underline"
                              onClick={() => {
                                openExternal.mutate(url, {
                                  onError: (error) =>
                                    toast(
                                      error instanceof Error
                                        ? error.message
                                        : 'Could not open link',
                                      'error',
                                    ),
                                });
                              }}
                            >
                              <ExternalLink
                                aria-hidden="true"
                                className="mt-0.5 h-3 w-3 shrink-0"
                              />
                              <span className="break-all">{url}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              {view.nextDay ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Next up</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm font-medium">
                      Day {view.nextDay.number} · {view.nextDay.title}
                    </p>
                    <p className="mt-1 text-xs text-fg-muted">
                      {view.nextDay.taskCount} tasks on {view.nextDay.date}
                    </p>
                  </CardContent>
                </Card>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <LogDrawer
        open={logTask !== null}
        task={logTask}
        roadmapId={roadmapId}
        onClose={() => setLogTask(null)}
      />
      <ReportDialog
        open={report !== null}
        date={report?.date ?? null}
        markdown={report?.markdown ?? ''}
        onClose={() => setReport(null)}
      />
    </>
  );
}
