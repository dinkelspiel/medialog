'use client';

import Error from '@/components/error';
import { sidebarRow } from '@/components/sidebar';
import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Toggle } from '@/components/ui/toggle';
import { api } from '@/trpc/react';
import { Bug, MessageCircle, Send, Sparkles, Wand2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { useAuthUser } from './AuthUserContext';

const labels = [
  { value: 'bug', name: 'Bug', icon: Bug },
  { value: 'feature', name: 'New feature', icon: Sparkles },
  { value: 'enhancement', name: 'Improvement', icon: Wand2 },
] as const;

export const Feedback = () => {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const user = useAuthUser();
  const id = useId();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [label, setLabel] = useState<(typeof labels)[number]['value']>('bug');
  const createIssue = api.github.createIssue.useMutation({
    onSuccess(data) {
      setBody('');
      setTitle('');
      setLabel('bug');
      setOpen(false);
      toast.success('Feedback sent', {
        action: (
          <Button asChild variant="link" size="sm" className="ml-auto">
            <Link href={data.issueUrl} target="_blank">
              View
            </Link>
          </Button>
        ),
      });
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className={sidebarRow}>
          <MessageCircle /> Send feedback
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Send feedback</DialogTitle>
          <DialogDescription>
            It becomes a public issue on GitHub.{' '}
            <Link
              target="_blank"
              className="rounded-tag text-accent-fg hover:underline"
              href={`https://github.com/${process.env.NEXT_PUBLIC_FEEDBACK_REPO_OWNER}/${process.env.NEXT_PUBLIC_FEEDBACK_REPO}/issues?q=is%3Aissue%20in%3Abody%20%22user%3A${user?.id}%22`}
            >
              See your issues
            </Link>
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={e => {
            e.preventDefault();
            createIssue.mutate({
              title,
              body,
              label,
              route: path ?? '',
            });
          }}
        >
          <div className="flex flex-wrap gap-2">
            {labels.map(({ value, name, icon: Icon }) => (
              <Toggle
                key={value}
                pressed={label === value}
                onPressedChange={() => setLabel(value)}
              >
                <Icon /> {name}
              </Toggle>
            ))}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-title`}>Title</Label>
            <Input
              id={`${id}-title`}
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-body`}>Description</Label>
            <Textarea
              id={`${id}-body`}
              required
              value={body}
              onChange={e => setBody(e.target.value)}
              className="min-h-32"
            />
          </div>
          {createIssue.error && (
            <Error title="The feedback wasn’t sent">
              {createIssue.error.message}
            </Error>
          )}
          <DialogFooter className="items-center sm:justify-between">
            <Link
              className="rounded-tag text-small text-fg-secondary hover:underline"
              target="_blank"
              href="https://medium.com/nyc-planning-digital/writing-a-proper-github-issue-97427d62a20f"
            >
              How do I write a good one?
            </Link>
            <SubmitButton
              type="submit"
              isPending={createIssue.isPending}
              className="sm:w-auto"
            >
              <Send /> Send
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
