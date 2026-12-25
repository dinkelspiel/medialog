import { Category, UserEntryStatus } from '@/prisma/generated/browser';
import { Bookmark, Check, LucideIcon, Pause, Play, X } from 'lucide-react';

/** The five statuses in the order they are offered, each with its icon and its colour. */
export const statuses: Record<
  UserEntryStatus,
  { icon: LucideIcon; label: string; color: string; tint: string }
> = {
  planning: {
    icon: Bookmark,
    label: 'Planning',
    color: 'text-status-planning',
    tint: 'bg-status-planning-tint',
  },
  watching: {
    icon: Play,
    label: 'Watching',
    color: 'text-status-watching',
    tint: 'bg-status-watching-tint',
  },
  paused: {
    icon: Pause,
    label: 'Paused',
    color: 'text-status-paused',
    tint: 'bg-status-paused-tint',
  },
  dnf: {
    icon: X,
    label: 'Did not finish',
    color: 'text-status-dnf',
    tint: 'bg-status-dnf-tint',
  },
  completed: {
    icon: Check,
    label: 'Completed',
    color: 'text-status-completed',
    tint: 'bg-status-completed-tint',
  },
};

/** The label for one entry: a book is read, the rest is watched. */
export const getStatusLabel = (status: UserEntryStatus, category: Category) => {
  if (status === 'planning')
    return category === 'Book' ? 'Planning to read' : 'Planning to watch';
  if (status === 'watching' && category === 'Book') return 'Reading';
  return statuses[status].label;
};
