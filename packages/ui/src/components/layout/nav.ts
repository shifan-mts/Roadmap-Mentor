import {
  CalendarCheck,
  History,
  LayoutDashboard,
  Map,
  NotebookPen,
  Settings,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/today', label: 'Today', icon: CalendarCheck },
  { to: '/roadmaps', label: 'Roadmaps', icon: Map },
  { to: '/journal', label: 'Journal', icon: NotebookPen },
  { to: '/mentor', label: 'Mentor', icon: Sparkles },
  { to: '/history', label: 'History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
];
