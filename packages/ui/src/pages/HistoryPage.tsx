import type { ExportFormat } from '@rm/contracts';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  useBackup,
  useExportAllReports,
  useExportReport,
  useRenderedReport,
  useReportList,
  useSettings,
} from '../api/hooks';
import { EmptyState, ErrorState, Loading, PageHeader } from '../components/states';
import { useToast } from '../components/toast';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { formatDate } from '../lib/dates';

const FORMATS: { format: ExportFormat; label: string }[] = [
  { format: 'markdown', label: 'Markdown' },
  { format: 'json', label: 'JSON' },
  { format: 'compact', label: 'Compact' },
];

export function HistoryPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const settings = useSettings();
  const roadmapId = settings.data?.activeRoadmapId;

  const reports = useReportList(roadmapId);
  const [selected, setSelected] = useState<string | null>(null);
  const rendered = useRenderedReport(roadmapId, selected ?? undefined);
  const exportReport = useExportReport(roadmapId);
  const exportAll = useExportAllReports(roadmapId);
  const backup = useBackup();

  useEffect(() => {
    if (!selected && reports.data && reports.data.length > 0) {
      setSelected(reports.data[0]?.date ?? null);
    }
  }, [reports.data, selected]);

  async function exportOne(format: ExportFormat) {
    if (!selected) return;
    try {
      const result = await exportReport.mutateAsync({ date: selected, format });
      if (result) toast(`Exported to ${result.path}`, 'success');
      else toast('Export cancelled');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Export failed', 'error');
    }
  }

  async function handleExportAll() {
    try {
      const result = await exportAll.mutateAsync();
      if (result) toast(`Exported ${result.files} reports to ${result.path}`, 'success');
      else toast('Export cancelled');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Export failed', 'error');
    }
  }

  async function handleBackup() {
    try {
      const result = await backup.mutateAsync();
      if (result) toast(`Backup written to ${result.path}`, 'success');
      else toast('Backup cancelled');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Backup failed', 'error');
    }
  }

  if (settings.isPending) return <Loading label="Loading history…" />;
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
        <PageHeader title="History" />
        <EmptyState
          title="No active roadmap"
          description="Reports appear here once you have a roadmap and some completed days."
          action={<Button onClick={() => navigate('/roadmaps')}>Import a roadmap</Button>}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="History"
        description="Past daily reports. Export a single day, the whole roadmap, or take a backup."
        actions={
          <>
            <Button variant="outline" onClick={handleExportAll} disabled={exportAll.isPending}>
              Export all
            </Button>
            <Button variant="outline" onClick={handleBackup} disabled={backup.isPending}>
              Backup
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Reports</CardTitle>
            {reports.data ? <Badge>{reports.data.length}</Badge> : null}
          </CardHeader>
          <CardContent>
            {reports.isPending ? <Loading label="Loading reports…" /> : null}
            {reports.isError ? (
              <ErrorState
                message={reports.error instanceof Error ? reports.error.message : undefined}
                onRetry={() => void reports.refetch()}
              />
            ) : null}
            {reports.isSuccess && reports.data.length === 0 ? (
              <EmptyState
                title="No reports yet"
                description="Complete a task to build your first daily report."
              />
            ) : null}

            <ul className="space-y-1">
              {reports.data?.map((report) => (
                <li key={report.date}>
                  <button
                    type="button"
                    aria-pressed={selected === report.date}
                    onClick={() => setSelected(report.date)}
                    className={
                      selected === report.date
                        ? 'flex w-full flex-wrap items-center gap-2 rounded-card bg-surface-muted px-3 py-2 text-left text-xs'
                        : 'flex w-full flex-wrap items-center gap-2 rounded-card px-3 py-2 text-left text-xs hover:bg-surface-muted'
                    }
                  >
                    <span className="font-medium">{formatDate(report.date)}</span>
                    <span className="text-fg-muted">{report.pctToday}%</span>
                    {report.hasFeedback ? <Badge variant="accent">Feedback</Badge> : null}
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>{selected ? `Report for ${formatDate(selected)}` : 'Report'}</CardTitle>
              <p className="mt-1 text-xs text-fg-muted">
                Rendered Markdown, ready to paste anywhere.
              </p>
            </div>
          </CardHeader>
          <CardContent>
            <div className="mb-3 flex flex-wrap gap-2">
              {FORMATS.map((item) => (
                <Button
                  key={item.format}
                  variant="outline"
                  size="sm"
                  disabled={!selected || exportReport.isPending}
                  onClick={() => void exportOne(item.format)}
                >
                  Export {item.label}
                </Button>
              ))}
            </div>

            {rendered.isPending && selected ? <Loading label="Rendering report…" /> : null}
            {rendered.isError ? (
              <ErrorState
                message={rendered.error instanceof Error ? rendered.error.message : undefined}
                onRetry={() => void rendered.refetch()}
              />
            ) : null}
            {rendered.data ? (
              <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-card border border-border bg-surface-muted p-3 font-mono text-[11px] leading-5">
                {rendered.data}
              </pre>
            ) : null}
            {!selected && reports.isSuccess && reports.data.length > 0 ? (
              <p className="text-xs text-fg-muted">Pick a date to view its report.</p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
