import { Route } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';

import { cn } from '../../lib/cn';
import { NAV_ITEMS } from './nav';

function Sidebar() {
  return (
    <aside className="sticky top-0 flex h-screen w-56 shrink-0 flex-col border-r border-border bg-surface max-[900px]:w-16">
      <div className="flex items-center gap-2 px-5 py-5 max-[900px]:justify-center max-[900px]:px-2">
        <Route aria-hidden="true" className="h-5 w-5 text-accent" />
        <span className="text-sm font-semibold tracking-tight max-[900px]:hidden">
          Roadmap Mentor
        </span>
      </div>
      <nav aria-label="Main" className="flex-1 space-y-1 px-3 max-[900px]:px-2">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            title={item.label}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-card px-3 py-2 text-sm transition-colors max-[900px]:justify-center max-[900px]:px-0',
                isActive
                  ? 'bg-surface-muted font-medium text-fg'
                  : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
              )
            }
          >
            <item.icon aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span className="max-[900px]:hidden">{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <p className="px-5 py-4 text-[11px] text-fg-muted max-[900px]:hidden">
        Local-first · offline ready
      </p>
    </aside>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-6xl px-8 py-8 max-[900px]:px-4">{children}</div>
      </main>
    </div>
  );
}
