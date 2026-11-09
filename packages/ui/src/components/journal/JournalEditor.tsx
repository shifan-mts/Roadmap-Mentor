import * as Dialog from '@radix-ui/react-dialog';
import type { JournalEntry } from '@rm/contracts';
import { useEffect, useState } from 'react';

import { useSaveJournal } from '../../api/hooks';
import { useToast } from '../toast';
import { Button } from '../ui/button';
import { Input, Textarea } from '../ui/input';
import { Field, Label } from '../ui/label';

export type JournalListItem = JournalEntry & { title: string; date: string };

interface JournalEditorProps {
  entry: JournalListItem | null;
  roadmapId: string | undefined;
  onClose: () => void;
}

export function JournalEditor({ entry, roadmapId, onClose }: JournalEditorProps) {
  const { toast } = useToast();
  const save = useSaveJournal(roadmapId);
  const [howDone, setHowDone] = useState('');
  const [blockers, setBlockers] = useState('');
  const [difficulty, setDifficulty] = useState<JournalEntry['difficulty']>(undefined);
  const [actualMin, setActualMin] = useState('');

  useEffect(() => {
    if (!entry) return;
    setHowDone(entry.howDone ?? '');
    setBlockers(entry.blockers ?? '');
    setDifficulty(entry.difficulty);
    setActualMin(entry.actualMin ? String(entry.actualMin) : '');
  }, [entry]);

  async function handleSave() {
    if (!entry) return;
    const minutes = Number.parseInt(actualMin, 10);
    try {
      await save.mutateAsync({
        taskKey: entry.taskKey,
        howDone: howDone.trim() || undefined,
        blockers: blockers.trim() || undefined,
        difficulty,
        actualMin: Number.isFinite(minutes) && minutes > 0 ? minutes : undefined,
      });
      toast('Log updated', 'success');
      onClose();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not save the log', 'error');
    }
  }

  return (
    <Dialog.Root open={entry !== null} onOpenChange={(next) => (next ? undefined : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col gap-4 overflow-y-auto border-l border-border bg-surface p-6 shadow-xl"
        >
          <div>
            <Dialog.Title className="text-base font-semibold">Edit log</Dialog.Title>
            <p className="mt-1 text-xs text-fg-muted">
              {entry?.title} · {entry?.date}
            </p>
          </div>

          <Field label="How did it go?" htmlFor="journal-how">
            <Textarea
              id="journal-how"
              rows={4}
              value={howDone}
              onChange={(event) => setHowDone(event.target.value)}
            />
          </Field>
          <Field label="Blockers" htmlFor="journal-blockers">
            <Textarea
              id="journal-blockers"
              rows={3}
              value={blockers}
              onChange={(event) => setBlockers(event.target.value)}
            />
          </Field>

          <div>
            <Label htmlFor="journal-difficulty">Difficulty</Label>
            <div id="journal-difficulty" className="flex gap-1">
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

          <Field label="Actual minutes" htmlFor="journal-minutes">
            <Input
              id="journal-minutes"
              type="number"
              min={0}
              inputMode="numeric"
              value={actualMin}
              onChange={(event) => setActualMin(event.target.value)}
            />
          </Field>

          <div className="mt-auto flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
