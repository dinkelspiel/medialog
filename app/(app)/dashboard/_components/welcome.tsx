'use client';

import AddLog from '@/components/addLog';
import EmptyState from '@/components/emptyState';
import { Button } from '@/components/ui/button';
import { FileUp, LucideIcon, Plus, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { ReactNode } from 'react';

/** What stands on Home until something is logged. */
const Welcome = () => (
  <div className="mx-auto flex w-full max-w-170 flex-col gap-6">
    <EmptyState title="Nothing here yet" className="pb-2">
      Films, series and books you log or plan to see gather here. Three ways to begin:
    </EmptyState>
    <ol className="flex flex-col">
      <Step
        icon={Plus}
        title="Log what you are watching or reading"
        text="Search for a title. If Medialog doesn’t have it, it comes from TMDB or Open Library."
        action={
          <AddLog>
            <Button>Log media</Button>
          </AddLog>
        }
      />
      <Step
        icon={FileUp}
        title="Bring your history"
        text="Your ratings, dates and reviews from Letterboxd or Goodreads, from the file they let you download."
        action={
          <Button asChild variant="outline">
            <Link href="/import">Import a file</Link>
          </Button>
        }
      />
      <Step
        icon={UsersRound}
        title="Find the people you know"
        text="Their ratings and reviews stand on the page of each title, and what they do in your feed."
        action={
          <Button asChild variant="outline">
            <Link href="/community/people">Find people</Link>
          </Button>
        }
      />
    </ol>
  </div>
);

const Step = ({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action: ReactNode }) => (
  <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line-faint py-4 last:border-b-0">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-poster bg-accent-tint text-accent-fg">
      <Icon className="size-4.5" />
    </span>
    <div className="min-w-0 flex-1 basis-60">
      <h2 className="font-medium">{title}</h2>
      <p className="text-small text-pretty text-fg-secondary">{text}</p>
    </div>
    {action}
  </li>
);

export default Welcome;
