import type { TaskStatus, TaskView, TaskType } from '@rm/contracts';
import { NotebookPen, Trash2 } from 'lucide-react';

import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/dates';
import { Badge, type BadgeProps } from '../ui/badge';
import { Button } from '../ui/button';

const TYPE_LABEL: Record<TaskType, string> = {
  learning: 'Learning',
  practical: 'Practice',
  revision: 'Revision',
  project: 'Project',
  other: 'Task',
};

const TYPE_VARIANT: Record<TaskType, BadgeProps['variant']> = {
  learning: 'neutral',
  practical: 'accent',
  revision: 'outline',
  project: 'accent',
  other: 'neutral',
};

interface TaskRowProps {
  task: TaskView;
  busy?: boolean;
  showDate?: boolean;
  onStatus: (status: TaskStatus) => void;
  onOpenLog: () => void;
  onDelete?: () => void;
}

export function TaskRow({ task, busy, showDate, onStatus, onOpenLog, onDelete }: TaskRowProps) {
  const done = task.status === 'done';
  const skipped = task.status === 'skipped';

  return (
    <li
      className={cn(
        'flex items-start gap-3 rounded-card border border-border bg-surface p-3',
        task.overdue && 'border-warning/40',
      )}
    >
      <input
        type="checkbox"
        className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[var(--accent)]"
        checked={done}
        disabled={busy}
        aria-label={`Mark ${task.title} as done`}
        onChange={() => onStatus(done ? 'pending' : 'done')}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'text-sm font-medium',
              (done || skipped) && 'text-fg-muted line-through decoration-fg-muted/60',
            )}
          >
            {task.title}
          </span>
          <Badge variant={TYPE_VARIANT[task.type]}>{TYPE_LABEL[task.type]}</Badge>
          {typeof task.estimateMin === 'number' ? <Badge>{task.estimateMin} min</Badge> : null}
          {showDate ? <Badge variant="outline">{formatDate(task.scheduledDate)}</Badge> : null}
          {skipped ? <Badge variant="warning">Skipped</Badge> : null}
          {task.journal ? (
            <Badge variant="success">
              <NotebookPen aria-hidden="true" className="h-3 w-3" />
              Logged
            </Badge>
          ) : null}
        </div>
        {task.outcome ? <p className="mt-1 text-xs text-fg-muted">{task.outcome}</p> : null}
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <Button variant="ghost" size="sm" onClick={onOpenLog}>
            {task.journal ? 'Edit log' : 'Log'}
          </Button>
          {!skipped ? (
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => onStatus('skipped')}>
              Skip
            </Button>
          ) : null}
          {task.status !== 'pending' ? (
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => onStatus('pending')}>
              Undo
            </Button>
          ) : null}
          {task.origin === 'custom' && onDelete ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={onDelete}
              aria-label={`Delete ${task.title}`}
            >
              <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
              Delete
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}
