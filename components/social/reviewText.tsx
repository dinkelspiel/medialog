'use client';

import { cn } from '@/lib/utils';
import { EyeOff } from 'lucide-react';
import { useState } from 'react';

const LONG = 280;
const FOLD = 'rounded-tag font-medium text-fg underline-offset-4 hover:underline touch-target';

/** Up to the last whole word within `length`. */
const shorten = (text: string, length: number) => {
  const cut = text.slice(0, length);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), length / 2)).trimEnd()}…`;
};

/**
 * What somebody wrote about a title: the beginning, and the rest when asked for. When the reader is in the middle of that
 * title, nothing of it is shown until they say so.
 */
const ReviewText = ({ notes, midway = false, full = false, className }: { notes: string; midway?: boolean; full?: boolean; className?: string }) => {
  const [open, setOpen] = useState(full);
  const [shown, setShown] = useState(!midway);

  if (!shown) {
    return (
      <p className={cn('text-fg-secondary', className)}>
        <EyeOff className="mr-1.5 inline size-4 align-[-3px] text-fg-tertiary" />
        You are in the middle of this.{' '}
        <button type="button" className={FOLD} onClick={() => setShown(true)}>
          Show the review
        </button>
      </p>
    );
  }
  const isLong = notes.length > LONG + 60;
  return (
    <div className={cn('text-fg-secondary', className)}>
      <p className="whitespace-pre-line text-pretty wrap-anywhere">
        {open || !isLong ? notes : shorten(notes, LONG)}
      </p>
      {isLong && !open && (
        <button type="button" className={FOLD} onClick={() => setOpen(true)}>
          Read all
        </button>
      )}
    </div>
  );
};

export default ReviewText;
