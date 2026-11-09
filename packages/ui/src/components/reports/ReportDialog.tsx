import * as Dialog from '@radix-ui/react-dialog';
import { Copy, X } from 'lucide-react';

import { useToast } from '../toast';
import { Button } from '../ui/button';

interface ReportDialogProps {
  open: boolean;
  date: string | null;
  markdown: string;
  onClose: () => void;
}

export function ReportDialog({ open, date, markdown, onClose }: ReportDialogProps) {
  const { toast } = useToast();

  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      toast('Report copied to clipboard', 'success');
    } catch {
      toast('Clipboard is not available', 'error');
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[85vh] w-[min(680px,92vw)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-card border border-border bg-surface p-6 shadow-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-base font-semibold">Daily report</Dialog.Title>
              <p className="mt-1 text-xs text-fg-muted">{date ?? ''}</p>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close report">
                <X aria-hidden="true" className="h-4 w-4" />
              </Button>
            </Dialog.Close>
          </div>

          <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap rounded-card border border-border bg-surface-muted p-3 font-mono text-[11px] leading-5">
            {markdown}
          </pre>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={copy}>
              <Copy aria-hidden="true" className="h-3.5 w-3.5" />
              Copy
            </Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
