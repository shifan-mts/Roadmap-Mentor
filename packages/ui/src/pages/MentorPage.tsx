import type { MentorPreview, MentorRunInput, Source } from '@rm/contracts';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  useAddCustomTask,
  useDecideAdjustment,
  useMentorFeedback,
  useMentorMemory,
  useMentorPreview,
  useOpenExternal,
  useRunMentor,
  useSaveMentorMemory,
  useSettings,
  useToday,
} from '../api/hooks';
import { FeedbackView } from '../components/mentor/FeedbackView';
import { EmptyState, ErrorState, Loading, PageHeader } from '../components/states';
import { useToast } from '../components/toast';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Textarea } from '../components/ui/input';
import { Field } from '../components/ui/label';
import { formatDate, todayIso } from '../lib/dates';

export function MentorPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const settings = useSettings();
  const roadmapId = settings.data?.activeRoadmapId;
  const today = useToday(roadmapId);
  const date = today.data?.date ?? todayIso();

  const feedback = useMentorFeedback(roadmapId, date);
  const memory = useMentorMemory(roadmapId);
  const previewRun = useMentorPreview();
  const run = useRunMentor();
  const decide = useDecideAdjustment(roadmapId);
  const addTask = useAddCustomTask(roadmapId);
  const saveMemory = useSaveMentorMemory(roadmapId);
  const openExternal = useOpenExternal();

  const [preview, setPreview] = useState<MentorPreview | null>(null);
  const [memoryText, setMemoryText] = useState('');

  useEffect(() => {
    setMemoryText(memory.data?.summaryMd ?? '');
  }, [memory.data]);

  if (settings.isPending) return <Loading label="Loading mentor…" />;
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
        <PageHeader title="Mentor" />
        <EmptyState
          title="No active roadmap"
          description="Import a roadmap to get feedback on your progress."
          action={<Button onClick={() => navigate('/roadmaps')}>Import a roadmap</Button>}
        />
      </>
    );
  }

  const input: MentorRunInput = {
    roadmapId,
    date,
    providerId: settings.data?.provider,
    withResearch: settings.data?.research.enabled,
  };
  const needsConfirm =
    settings.data?.provider !== 'ollama' && settings.data?.confirmBeforeCloudSend === true;

  async function showPreview() {
    try {
      setPreview(await previewRun.mutateAsync(input));
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not build the preview', 'error');
    }
  }

  async function send() {
    try {
      await run.mutateAsync(input);
      setPreview(null);
      toast('Mentor feedback ready', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Mentor run failed', 'error');
    }
  }

  function openSource(source: Source) {
    openExternal.mutate(source.url, {
      onError: (error) =>
        toast(error instanceof Error ? error.message : 'Could not open the link', 'error'),
    });
  }

  const busy = previewRun.isPending || run.isPending;

  return (
    <>
      <PageHeader
        title="Mentor"
        description={`Feedback for ${formatDate(date)} · ${settings.data?.provider ?? 'ollama'}`}
        actions={
          <>
            <Button variant="outline" onClick={showPreview} disabled={busy}>
              Preview payload
            </Button>
            <Button
              onClick={() => {
                if (needsConfirm) void showPreview();
                else void send();
              }}
              disabled={busy}
            >
              {run.isPending ? 'Thinking…' : 'Get feedback'}
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        {preview ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Payload preview</CardTitle>
                <p className="mt-1 text-xs text-fg-muted">
                  This exact text will be sent to {preview.providerId}.
                </p>
              </div>
              <Badge variant="accent">~{preview.approxTokens} tokens</Badge>
            </CardHeader>
            <CardContent>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-card border border-border bg-surface-muted p-3 font-mono text-[11px] leading-5">
                {preview.promptText}
              </pre>
              {preview.sources.length > 0 ? (
                <div>
                  <h3 className="text-xs font-semibold text-fg-muted">
                    Sources included ({preview.sources.length})
                  </h3>
                  <ul className="mt-1 space-y-1">
                    {preview.sources.map((source) => (
                      <li key={source.id} className="text-xs text-fg-muted">
                        {source.site} · {source.title}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="flex gap-2">
                <Button onClick={send} disabled={run.isPending}>
                  {run.isPending ? 'Sending…' : 'Confirm and send'}
                </Button>
                <Button variant="ghost" onClick={() => setPreview(null)}>
                  Cancel
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {feedback.isPending ? <Loading label="Loading feedback…" /> : null}
        {feedback.isError ? (
          <ErrorState
            message={feedback.error instanceof Error ? feedback.error.message : undefined}
            onRetry={() => void feedback.refetch()}
          />
        ) : null}
        {feedback.isSuccess && !feedback.data ? (
          <EmptyState
            title="No feedback for today"
            description="Run the mentor once you have finished a few tasks. You can preview the payload first."
            action={
              <Button onClick={() => void showPreview()} disabled={busy}>
                Preview payload
              </Button>
            }
          />
        ) : null}

        {feedback.data ? (
          <FeedbackView
            feedback={feedback.data}
            pendingAdjustmentId={decide.isPending ? (decide.variables?.adjustmentId ?? null) : null}
            onOpenSource={openSource}
            onDecide={(adjustmentId, decision) => {
              decide.mutate(
                { adjustmentId, decision },
                {
                  onSuccess: () => toast(`Adjustment ${decision}`, 'success'),
                  onError: (error) =>
                    toast(error instanceof Error ? error.message : 'Could not update', 'error'),
                },
              );
            }}
            onAddTask={(text) => {
              addTask.mutate(
                { date, title: text, fromFeedbackId: feedback.data?.id },
                {
                  onSuccess: () => toast('Custom task added for today', 'success'),
                  onError: (error) =>
                    toast(error instanceof Error ? error.message : 'Could not add task', 'error'),
                },
              );
            }}
          />
        ) : null}

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Mentor memory</CardTitle>
              <p className="mt-1 text-xs text-fg-muted">
                A rolling summary the mentor keeps about you. Edit it freely.
              </p>
            </div>
            {memory.data ? <Badge>v{memory.data.version}</Badge> : null}
          </CardHeader>
          <CardContent>
            {memory.isPending ? <Loading label="Loading memory…" /> : null}
            {memory.isError ? (
              <ErrorState
                message={memory.error instanceof Error ? memory.error.message : undefined}
                onRetry={() => void memory.refetch()}
              />
            ) : null}
            {memory.isSuccess ? (
              <>
                <Field label="Rolling summary" htmlFor="mentor-memory">
                  <Textarea
                    id="mentor-memory"
                    rows={5}
                    value={memoryText}
                    placeholder="No memory yet. The mentor will write one after a run."
                    onChange={(event) => setMemoryText(event.target.value)}
                  />
                </Field>
                <Button
                  onClick={() => {
                    saveMemory.mutate(memoryText, {
                      onSuccess: () => toast('Memory saved', 'success'),
                      onError: (error) =>
                        toast(
                          error instanceof Error ? error.message : 'Could not save memory',
                          'error',
                        ),
                    });
                  }}
                  disabled={
                    saveMemory.isPending || memoryText.trim() === (memory.data?.summaryMd ?? '')
                  }
                >
                  {saveMemory.isPending ? 'Saving…' : 'Save memory'}
                </Button>
              </>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
