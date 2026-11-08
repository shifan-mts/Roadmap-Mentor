import * as Dialog from '@radix-ui/react-dialog';
import type { JournalEntry, TaskView } from '@rm/contracts';
import { useEffect, useState } from 'react';

import { useSaveJournal } from '../../api/hooks';
import { useToast } from '../toast';
import { Button } from '../ui/button';
import { Field, Label } from '../ui/label';
import { Input, Textarea } from '../ui/input';

interface LogDrawerProps {
  open: boolean;
  task: TaskView | null;
  roadmapId: string | undefined;
  onClose: () => void;
}

export function LogDrawer({ open, task, roadmapId, onClose }: LogDrawerProps) {
  const { toast } = useToast();
  const save = useSaveJournal(roadmapId);
  const [howDone, setHowDone] = useState('');
  const [blockers, setBlockers] = useState('');
  const [difficulty, setDifficulty] = useState<JournalEntry['difficulty']>(undefined);
  const [actualMin, setActualMin] = useState('');

  useEffect(() => {
    if (!open || !task) return;
    setHowDone(task.journal?.howDone ?? '');
    setBlockers(task.journal?.blockers ?? '');
    setDifficulty(task.journal?.difficulty);
    setActualMin(task.journal?.actualMin ? String(task.journal.actualMin) : '');
  }, [open, task]);

  async function handleSave() {
    if (!task) return;
    const minutes = Number.parseInt(actualMin, 10);
    try {
      await save.mutateAsync({
        taskKey: task.key,
        howDone: howDone.trim() || undefined,
        blockers: blockers.trim() || undefined,
        difficulty,
        actualMin: Number.isFinite(minutes) && minutes > 0 ? minutes : undefined,
      });
      toast('Log saved', 'success');
      onClose();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not save the log', 'error');
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col gap-4 overflow-y-auto border-l border-border bg-surface p-6 shadow-xl"
        >
          <div>
            <Dialog.Title className="text-base font-semibold">Task log</Dialog.Title>
            <p className="mt-1 text-xs text-fg-muted">{task?.title}</p>
          </div>

          <Field label="How did it go?" htmlFor="log-how">
            <Textarea
              id="log-how"
              rows={4}
              value={howDone}
              placeholder="What did you build or learn?"
              onChange={(event) => setHowDone(event.target.value)}
            />
          </Field>

          <Field label="Blockers" htmlFor="log-blockers">
            <Textarea
              id="log-blockers"
              rows={3}
              value={blockers}
              placeholder="What slowed you down?"
              onChange={(event) => setBlockers(event.target.value)}
            />
          </Field>

          <div>
            <Label htmlFor="log-difficulty">Difficulty</Label>
            <div id="log-difficulty" className="flex gap-1">
              {([1, 2, 3, 4, 5] as const).map((value) => (
                <Button
                  key={value}
                  size="sm"
                  variant={difficulty === value ? 'primary' : 'outline'}
                  aria-pressed={difficulty === value}
                  onClick={() => setDifficulty(difficulty === value ? undefined : value)}
                >
                  {value}
                </Button>
              ))}
            </div>
          </div>

          <Field label="Actual minutes" htmlFor="log-minutes" hint="Optional, used in reports.">
            <Input
              id="log-minutes"
              type="number"
              min={0}
              inputMode="numeric"
              value={actualMin}
              onChange={(event) => setActualMin(event.target.value)}
            />
          </Field>

          <div className="mt-auto flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save log'}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
