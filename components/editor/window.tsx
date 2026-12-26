'use client';

import dynamic from 'next/dynamic';
import { ReactNode, useRef, useState } from 'react';
import SubmitButton from '../submitButton';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import EditorFrame, { EditorHandle, EditorSkeleton } from './frame';

/** The calendar and the lists come with the first editor somebody opens, not with every page. */
const EntryEditor = dynamic(() => import('./editor'), { loading: EditorSkeleton });

/**
 * The editor in its window. Open it with `open` and `setOpen`, or put a button in `children` that does. Closing it with
 * something unsaved asks first.
 */
const EditorWindow = ({
  id,
  children,
  open: controlledOpen,
  setOpen: controlledSetOpen,
}: {
  id: { userEntryId: number } | { entryId: number };
  children?: ReactNode;
  open?: boolean;
  setOpen?: (open: boolean) => void;
}) => {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = controlledOpen ?? ownOpen;
  const setOpen = controlledSetOpen ?? setOwnOpen;
  /** Another time of the same title than the window was opened with. */
  const [other, setOther] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const editor = useRef<EditorHandle>(null);

  const close = () => {
    setAsking(false);
    setOther(null);
    setOpen(false);
  };

  return (
    <>
      <EditorFrame
        open={open}
        setOpen={next => {
          if (next) setOpen(true);
          else if (editor.current?.isDirty()) setAsking(true);
          else close();
        }}
        trigger={children}
      >
        <EntryEditor
          id={other ? { userEntryId: other } : id}
          onId={setOther}
          onClose={close}
          handle={editor}
        />
      </EditorFrame>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save your review?</DialogTitle>
            <DialogDescription>
              You changed something and haven’t saved it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                editor.current?.discard();
                close();
              }}
            >
              Don’t save
            </Button>
            <SubmitButton
              className="sm:w-auto"
              isPending={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await editor.current?.save();
                  close();
                } catch {
                  // The message says why. What was written is still in the editor.
                  setAsking(false);
                } finally {
                  setSaving(false);
                }
              }}
            >
              Save
            </SubmitButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default EditorWindow;
