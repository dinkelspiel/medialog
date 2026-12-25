'use client';

import Error from '@/components/error';
import SectionLabel from '@/components/sectionLabel';
import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useQuery } from '@tanstack/react-query';
import { Download, Images, MessageSquareText, Share } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';

const never = () => () => {};
const canShareFiles = () => {
  try {
    return !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], 'a.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
};
const isPhone = () => window.matchMedia('(pointer: coarse)').matches;
const canCopyPictures = () => typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;

/** What this browser can do. On the server, and for the first moment here, nothing. */
const useAbility = (ability: () => boolean) => useSyncExternalStore(never, ability, () => false);

/**
 * Shares your own year as a picture with a message. On a phone one tap opens its own sheet with both; elsewhere, and on a
 * phone that can't share files, a window has the picture and what to do with it.
 */
const SharePicture = ({ path, username, year, picture, hidden }: {
  /** Of the page. */
  path: string;
  username: string;
  year: number;
  /** The address of the picture, or null when nothing in this year is public. */
  picture: string | null;
  /** Not all of the year is in it. */
  hidden: boolean;
}) => {
  const [open, setOpen] = useState(false);
  /** Tapped before the picture was there. */
  const [waiting, setWaiting] = useState(false);
  const sharesFiles = useAbility(canShareFiles);
  const phone = useAbility(isPhone);
  const atOnce = sharesFiles && phone && picture !== null;

  // A browser only opens its sheet right after a tap, so on a phone the picture is here before that.
  const made = useQuery({
    queryKey: ['year-picture', picture],
    enabled: picture !== null && (atOnce || open),
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const answer = await fetch(picture!);
      if (!answer.ok) throw new globalThis.Error(answer.status === 429 ? 'Too many pictures were made just now. Try again in a minute.' : 'It couldn’t be made. Try again.');
      // A page of the proxy in between, or half an answer, is no picture either.
      if (!answer.headers.get('content-type')?.startsWith('image/png')) throw new globalThis.Error('It couldn’t be made. Try again.');
      const file = new File([await answer.blob()], `medialog-${username}-${year}.png`, { type: 'image/png' });
      return { file, address: URL.createObjectURL(file) };
    },
  });
  const message = () => `This is my Medialog wrapped for ${year}. See more: ${new URL(path, window.location.origin).href}`;

  const share = async (picture: File) => {
    try {
      await navigator.share({ files: [picture], text: message() });
    } catch (error) {
      // Closing the sheet without sending is no failure. Anything else is: the window has other ways, and a new tap.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (open) toast.error('It couldn’t be shared. Copy or download it instead.');
      else setOpen(true);
    }
  };

  const press = async () => {
    if (!atOnce) return setOpen(true);
    if (made.data) return share(made.data.file);
    setWaiting(true);
    const { data } = await made.refetch({ cancelRefetch: false });
    setWaiting(false);
    // Without a picture the window says why, and can try again.
    if (data) await share(data.file);
    else setOpen(true);
  };

  return (
    <>
      <SubmitButton variant="outline" className="w-auto" isPending={waiting} onClick={press} aria-haspopup={atOnce ? undefined : 'dialog'}>
        <Share /> Share
      </SubmitButton>
      <span role="status" className="sr-only">{waiting && 'Making your picture…'}</span>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={picture === null ? undefined : 'sm:max-w-210'}>
          <DialogHeader>
            <DialogTitle>{picture === null ? 'Nothing to share yet' : `Share your ${year}`}</DialogTitle>
            <DialogDescription>
              {picture === null
                ? `Nothing in your ${year} is public, and a picture only has what everyone may see. Change who can see an entry in its editor, and it counts here.`
                : hidden
                  ? 'Some of your year isn’t public. The picture only has what everyone may see, so its numbers are lower than yours.'
                  : 'A picture for your friends, and a message to go with it.'}
            </DialogDescription>
          </DialogHeader>
          {picture !== null && (
            <Contents
              file={made.data?.file}
              address={made.data?.address}
              error={made.isFetching ? null : made.error}
              retry={() => void made.refetch()}
              alt={`${username}’s ${year} on Medialog, as a picture`}
              message={message}
              share={sharesFiles ? share : undefined}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

const Contents = ({ file, address, error, retry, alt, message, share }: {
  file: File | undefined;
  /** Of the picture in this browser, for the window and the download. */
  address: string | undefined;
  error: { message: string } | null;
  retry: () => void;
  alt: string;
  message: () => string;
  share?: (picture: File) => Promise<void>;
}) => {
  const copiesPictures = useAbility(canCopyPictures);

  const copy = async (what: 'Picture' | 'Message', write: () => Promise<void>) => {
    try {
      await write();
      toast.success(`${what} copied`);
    } catch {
      toast.error(what === 'Picture' ? 'It couldn’t be copied. Download it instead.' : 'It couldn’t be copied. Select the text and copy it.');
    }
  };

  return (
    <div className="grid gap-5 sm:grid-cols-[auto_1fr]">
      <div className="mx-auto w-full max-w-72 sm:w-[min(27rem,calc((100dvh-13rem)*0.8))] sm:max-w-none">
        {address ? (
          // Made here and shown once: nothing for next/image to add.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={address} alt={alt} width={1080} height={1350} className="aspect-4/5 h-auto w-full rounded-card shadow-2" />
        ) : error ? (
          <div className="flex aspect-4/5 flex-col items-stretch justify-center gap-3">
            <Error title="No picture">{error.message}</Error>
            <Button variant="outline" onClick={retry}>Try again</Button>
          </div>
        ) : (
          <div className="relative flex aspect-4/5 items-center justify-center">
            <Skeleton className="absolute inset-0 rounded-card" />
            <p role="status" className="relative text-small text-fg-secondary">Making your picture…</p>
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <SectionLabel>Message</SectionLabel>
          <p className="select-all rounded-field bg-overlay px-3 py-2.5 text-body wrap-anywhere">{message()}</p>
        </div>
        <div className="flex flex-col gap-2 sm:mt-auto">
          {share && (
            <Button disabled={!file} onClick={() => file && void share(file)}>
              <Share /> Share picture and message
            </Button>
          )}
          {copiesPictures && (
            <Button
              variant={share ? 'outline' : 'default'}
              disabled={!file}
              onClick={() => file && void copy('Picture', () => navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]))}
            >
              <Images /> Copy picture
            </Button>
          )}
          <Button variant="outline" onClick={() => void copy('Message', () => navigator.clipboard.writeText(message()))}>
            <MessageSquareText /> Copy message
          </Button>
          {address ? (
            <Button asChild variant="outline">
              <a href={address} download={file!.name}>
                <Download /> Download PNG
              </a>
            </Button>
          ) : (
            <Button variant="outline" disabled>
              <Download /> Download PNG
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default SharePicture;
