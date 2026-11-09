import { ArrowRight, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import {
  useMentorFeedback,
  useMentorHistory,
  useProgressOverview,
  useProgressSeries,
  useRoadmap,
  useSettings,
  useToday,
} from '../api/hooks';
import { DailyChart, WeeklyChart } from '../components/charts/ProgressCharts';
import { EmptyState, ErrorState, Loading, PageHeader } from '../components/states';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { formatDate } from '../lib/dates';

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <Card>
      <p className="text-xs font-medium text-fg-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      {hint ? <p className="mt-1 text-[11px] text-fg-muted">{hint}</p> : null}
    </Card>
  );
}

export function OverviewPage() {
  const navigate = useNavigate();
  const settings = useSettings();
  const roadmapId = settings.data?.activeRoadmapId;
  const roadmap = useRoadmap(roadmapId);
  const overview = useProgressOverview(roadmapId);
  const series = useProgressSeries(roadmapId);
  const today = useToday(roadmapId);
  const todayFeedback = useMentorFeedback(roadmapId, today.data?.date);
  const history = useMentorHistory(roadmapId);

  if (settings.isPending) return <Loading label="Loading dashboard…" />;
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
        <PageHeader title="Overview" />
        <EmptyState
          title="No active roadmap"
          description="Import a Markdown roadmap to see your progress here."
          action={<Button onClick={() => navigate('/roadmaps')}>Import a roadmap</Button>}
        />
      </>
    );
  }
  if (overview.isPending || series.isPending) return <Loading label="Loading your progress…" />;
  if (overview.isError || series.isError) {
    const error = overview.error ?? series.error;
    return (
      <ErrorState
        message={error instanceof Error ? error.message : undefined}
        onRetry={() => {
          void overview.refetch();
          void series.refetch();
        }}
      />
    );
  }

  const stats = overview.data;
  const doneToday = today.data?.tasks.filter((task) => task.status === 'done').length ?? 0;
  const plannedToday = today.data?.tasks.length ?? 0;
  const tip = todayFeedback.data ?? history.data?.[0];

  return (
    <>
      <PageHeader
        title="Overview"
        description={
          roadmap.data
            ? `${roadmap.data.meta.title} · day ${stats.currentDay ?? '–'} of ${roadmap.data.meta.durationDays}`
            : 'Your roadmap at a glance.'
        }
        actions={
          <Button variant="outline" onClick={() => navigate('/today')}>
            Go to today
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Button>
        }
      />

      <div className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat
            label="Overall progress"
            value={`${stats.pctDone}%`}
            hint={`${stats.done} of ${stats.totalTasks - stats.skipped} tasks done`}
          />
          <Stat
            label="Streak"
            value={`${stats.streakDays} days`}
            hint="Consecutive days with at least one task done"
          />
          <Stat
            label="Today"
            value={`${doneToday}/${plannedToday}`}
            hint={plannedToday === 0 ? 'Nothing scheduled' : 'Tasks completed today'}
          />
          <Card>
            <p className="text-xs font-medium text-fg-muted">Schedule</p>
            <div className="mt-2">
              {stats.behindByDays === 0 ? (
                <Badge variant="success">On track</Badge>
              ) : (
                <Badge variant="warning">{stats.behindByDays} days behind</Badge>
              )}
            </div>
            <p className="mt-2 text-[11px] text-fg-muted">
              {stats.overdueCount} overdue task{stats.overdueCount === 1 ? '' : 's'}
            </p>
          </Card>
        </div>

        <div className="grid gap-3 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <div>
                <CardTitle>Daily plan vs done</CardTitle>
                <CardDescription>Every day of the roadmap, planned and completed.</CardDescription>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-fg-muted">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-border" /> Planned
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-accent" /> Done
                </span>
              </div>
            </CardHeader>
            <CardContent>
              <DailyChart data={series.data.daily} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Next milestone</CardTitle>
                <CardDescription>Where the next chunk of work ends.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {stats.nextMilestone ? (
                <div>
                  <p className="text-sm font-medium">{stats.nextMilestone.title}</p>
                  <p className="mt-1 text-xs text-fg-muted">
                    Day {stats.nextMilestone.day} · {formatDate(stats.nextMilestone.date)}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-fg-muted">All milestones reached. Nicely done.</p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Weekly completion</CardTitle>
                <CardDescription>Share of planned work completed each week.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <WeeklyChart data={series.data.weekly} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-1.5">
                  <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-accent" />
                  Latest mentor tip
                </CardTitle>
                <CardDescription>
                  {tip ? `Feedback for ${formatDate(tip.date)}` : 'No mentor feedback yet.'}
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {tip ? (
                <>
                  <p className="text-sm">{tip.summary}</p>
                  <p className="mt-3 text-[11px] text-fg-muted">
                    {tip.provider} · {tip.model} · {tip.sources.length} source
                    {tip.sources.length === 1 ? '' : 's'}
                  </p>
                  <Link
                    to="/mentor"
                    className="mt-2 inline-flex text-xs font-medium text-accent hover:underline"
                  >
                    Open mentor
                  </Link>
                </>
              ) : (
                <EmptyState
                  title="Ask the mentor"
                  description="Get feedback on your week once you have a few completed days."
                  action={<Button onClick={() => navigate('/mentor')}>Open mentor</Button>}
                />
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
