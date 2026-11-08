import type { SelectHTMLAttributes } from 'react';

import { cn } from '../../lib/cn';

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'h-10 w-full rounded-card border border-border bg-surface px-3 text-sm text-fg disabled:opacity-60',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}
