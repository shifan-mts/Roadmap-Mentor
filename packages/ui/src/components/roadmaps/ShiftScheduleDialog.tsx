import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useState } from 'react';

import { useShiftSchedule } from '../../api/hooks';
import { formatShiftDays } from '../../lib/dates';
import { useToast } from '../toast';
import { Button } from '../ui/button';
import { Field } from '../ui/label';
import { Input } from '../ui/input';

interface ShiftScheduleDialogProps {
  open: boolean;
  roadmapId: string;
  currentDay: number;
  todayUnscheduled?: boolean;
  lastDay: number;
  onClose: () => void;
}

export function ShiftScheduleDialog({
  open,
  roadmapId,
  currentDay,
  todayUnscheduled = false,
  lastDay,
  onClose,
}: ShiftScheduleDialogProps) {
  const { toast } = useToast();
  const shift = useShiftSchedule();
  const [fromDay, setFromDay] = useState(String(currentDay));
  const [days, setDays] = useState('1');

  useEffect(() => {
    if (open) {
      setFromDay(String(currentDay));
      setDays('1');
    }
  }, [open, currentDay]);

  async function apply() {
    const start = Number.parseInt(fromDay, 10);
    const amount = Number.parseInt(days, 10);
    if (!Number.isFinite(start) || !Number.isFinite(amount) || amount === 0) {
      toast('Enter a day and a non-zero shift', 'error');
      return;
    }
    try {
      await shift.mutateAsync({ roadmapId, fromDay: start, days: amount });
      toast(`Shifted Day ${start} onward by ${formatShiftDays(amount)}`, 'success');
      onClose();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not shift the schedule', 'error');
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 w-[min(420px,92vw)] -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-card border border-border bg-surface p-6 shadow-xl"
        >
          <div>
            <Dialog.Title className="text-base font-semibold">Shift schedule</Dialog.Title>
            <p className="mt-1 text-xs text-fg-muted">
              Today follows the active roadmap. Move the start of day {fromDay || '–'} onwards. Use
              a negative number to pull it earlier.
            </p>
            {todayUnscheduled ? (
              <p className="mt-1 text-xs text-fg-muted">
                No roadmap day is scheduled for today; the default is the next scheduled day.
              </p>
            ) : null}
          </div>

          <Field label="From day" htmlFor="shift-from" hint="The first day to move.">
            <Input
              id="shift-from"
              type="number"
              min={1}
              max={lastDay}
              value={fromDay}
              onChange={(event) => setFromDay(event.target.value)}
            />
          </Field>
          <Field
            label="Days to shift"
            htmlFor="shift-days"
            hint="Negative values pull the date earlier."
          >
            <Input
              id="shift-days"
              type="number"
              value={days}
              onChange={(event) => setDays(event.target.value)}
            />
          </Field>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={apply} disabled={shift.isPending}>
              {shift.isPending ? 'Shifting…' : 'Shift schedule'}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
