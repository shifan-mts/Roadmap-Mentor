import type { MentorAdjustment, MentorFeedback, Source } from '@rm/contracts';
import { AlertTriangle, ExternalLink } from 'lucide-react';

import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

interface FeedbackViewProps {
  feedback: MentorFeedback;
  pendingAdjustmentId: string | null;
  onOpenSource: (source: Source) => void;
  onDecide: (adjustmentId: string, decision: 'accepted' | 'rejected') => void;
  onAddTask: (text: string) => void;
}

function SourceLink({ source, onOpen }: { source: Source; onOpen: (source: Source) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(source)}
      className="flex w-full items-start gap-2 rounded-card border border-border px-2 py-1.5 text-left hover:bg-surface-muted"
    >
      <ExternalLink aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 text-accent" />
      <span className="min-w-0">
        <span className="block truncate text-xs font-medium">{source.title}</span>
        <span className="mt-0.5 flex flex-wrap gap-1 text-[10px] text-fg-muted">
          <span>{source.site}</span>
          {typeof source.score === 'number' ? <span>· {source.score} points</span> : null}
          {source.createdAt ? <span>· {source.createdAt}</span> : null}
        </span>
      </span>
    </button>
  );
}

function AdjustmentRow({
  adjustment,
  pending,
  onDecide,
  onAddTask,
}: {
  adjustment: MentorAdjustment;
  pending: boolean;
  onDecide: FeedbackViewProps['onDecide'];
  onAddTask: FeedbackViewProps['onAddTask'];
}) {
  return (
    <li className="rounded-card border border-border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs">{adjustment.text}</span>
        <Badge variant="outline">{adjustment.kind.replace('_', ' ')}</Badge>
        <Badge variant={adjustment.status === 'accepted' ? 'success' : 'neutral'}>
          {adjustment.status}
        </Badge>
      </div>
      {adjustment.status === 'proposed' ? (
        <div className="mt-2 flex gap-1">
          <Button size="sm" disabled={pending} onClick={() => onDecide(adjustment.id, 'accepted')}>
            Accept
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => onDecide(adjustment.id, 'rejected')}
          >
            Reject
          </Button>
        </div>
      ) : null}
      {adjustment.status === 'accepted' && adjustment.kind === 'add_task' ? (
        <Button
          size="sm"
          variant="ghost"
          className="mt-2"
          onClick={() => onAddTask(adjustment.text)}
        >
          Add as custom task
        </Button>
      ) : null}
    </li>
  );
}

export function FeedbackView({
  feedback,
  pendingAdjustmentId,
  onOpenSource,
  onDecide,
  onAddTask,
}: FeedbackViewProps) {
  const sourcesById = new Map(feedback.sources.map((source) => [source.id, source]));
  // Sources already cited under an advice item are rendered there; only show
  // the extra evidence card for sources the model gathered but did not cite.
  const citedIds = new Set(feedback.advice.flatMap((item) => item.sourceIds));
  const uncitedSources = feedback.sources.filter((source) => !citedIds.has(source.id));

  return (
    <div className="space-y-4">
      {feedback.degraded === 'plain_text' ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-card border border-warning/40 bg-warning/10 px-4 py-2 text-xs text-warning"
        >
          <AlertTriangle aria-hidden="true" className="h-4 w-4" />
          The model did not return structured JSON, so this feedback is shown as plain text.
        </div>
      ) : null}

      {feedback.degraded === 'no_sources' ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-card border border-warning/40 bg-warning/10 px-4 py-2 text-xs text-warning"
        >
          <AlertTriangle aria-hidden="true" className="h-4 w-4" />
          No external evidence — this feedback is the model&apos;s interpretation only.
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Summary</CardTitle>
          <Badge variant="accent">{feedback.provider}</Badge>
        </CardHeader>
        <CardContent>
          <p className="text-sm">{feedback.summary}</p>
          <p className="text-[11px] text-fg-muted">
            {feedback.model} · prompt {feedback.promptVersion}
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Wins</CardTitle>
          </CardHeader>
          <CardContent>
            {feedback.wins.length > 0 ? (
              <ul className="list-disc space-y-1 pl-4 text-xs">
                {feedback.wins.map((win) => (
                  <li key={win}>{win}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-fg-muted">No wins recorded for this day.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Gaps</CardTitle>
          </CardHeader>
          <CardContent>
            {feedback.gaps.length > 0 ? (
              <ul className="list-disc space-y-1 pl-4 text-xs">
                {feedback.gaps.map((gap) => (
                  <li key={gap}>{gap}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-fg-muted">Nothing flagged.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {uncitedSources.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Additional evidence ({uncitedSources.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1">
              {uncitedSources.map((source) => (
                <li key={source.id}>
                  <SourceLink source={source} onOpen={onOpenSource} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Advice</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-4">
            {feedback.advice.map((item, index) => (
              <li key={`${item.text}-${index}`}>
                <Badge variant={item.basis === 'source' ? 'accent' : 'outline'}>
                  {item.basis === 'source' ? 'Source' : 'Interpretation'}
                </Badge>
                <p className="mt-1.5 text-xs">{item.text}</p>
                {item.sourceIds.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {item.sourceIds.map((id) => {
                      const source = sourcesById.get(id);
                      return source ? (
                        <li key={id}>
                          <SourceLink source={source} onOpen={onOpenSource} />
                        </li>
                      ) : null;
                    })}
                  </ul>
                ) : null}
              </li>
            ))}
            {feedback.advice.length === 0 ? (
              <li className="text-xs text-fg-muted">
                No specific advice was returned for this run.
              </li>
            ) : null}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tomorrow</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm font-medium">{feedback.tomorrow.focus}</p>
          <ul className="mt-3 space-y-2">
            {feedback.tomorrow.adjustments.map((adjustment) => (
              <AdjustmentRow
                key={adjustment.id}
                adjustment={adjustment}
                pending={pendingAdjustmentId === adjustment.id}
                onDecide={onDecide}
                onAddTask={onAddTask}
              />
            ))}
            {feedback.tomorrow.adjustments.length === 0 ? (
              <li className="text-xs text-fg-muted">No adjustments proposed.</li>
            ) : null}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
