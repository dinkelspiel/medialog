'use client';

import Error from '@/components/error';
import SectionLabel from '@/components/sectionLabel';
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
import { Copy, Download, Image as ImageIcon, MessageSquareText, Share } from 'lucide-react';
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
/** On a phone, Share opens its own sheet at once. A computer's sheet has little in it, so there it is a window. */
const sharesAtOnce = () => window.matchMedia('(pointer: coarse)').matches && !!navigator.share;
const canCopyPictures = () => typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;

/** What this browser can do. On the server, and for the first moment here, nothing. */
const useAbility = (ability: () => boolean) => useSyncExternalStore(never, ability, () => false);

/** Closing the sheet without sending is no failure. */
const isClosed = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

/**
 * Shares your own year: a message with the address of the page, under which chat apps show the card. The tall picture is
 * there as well, in a window, for where an address doesn't work.
 */
const ShareOwn = ({ path, username, year, card, picture, hidden }: {
  /** Of the page. */
  path: string;
  username: string;
  year: number;
  /** The addresses of the wide and the tall picture, or null when nothing in this year is public. */
  card: string | null;
  picture: string | null;
  /** Not all of the year is in them. */
  hidden: boolean;
}) => {
  /** What the window was opened for, which comes first in it. It keeps it while it closes. */
  const [dialog, setDialog] = useState<{ open: boolean; first: 'message' | 'picture' }>({ open: false, first: 'message' });
  const show = (first: 'message' | 'picture') => setDialog({ open: true, first });
  const atOnce = useAbility(sharesAtOnce) && picture !== null;

  // A chat app asks for the card once, right after the message is sent, and remembers what it got. Asked for here, without
  // its contents, it is drawn before that.
  useQuery({
    queryKey: ['year-card', card],
    enabled: card !== null,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => (await fetch(card!, { method: 'HEAD' })).ok,
  });
  const made = useQuery({
    queryKey: ['year-picture', picture],
    enabled: picture !== null && dialog.open,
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

  const press = async () => {
    if (!atOnce) return show('message');
    try {
      // The address is in the text and nowhere else: with a `url` as well, some apps show it twice.
      await navigator.share({ text: message() });
    } catch (error) {
      if (!isClosed(error)) show('message');
    }
  };

  return (
    <>
      <div className="flex items-center gap-1">
        <Button variant="outline" onClick={press} aria-haspopup={atOnce ? undefined : 'dialog'}>
          <Share /> Share
        </Button>
        {/* By CSS and not by what the browser says it can do: a button that comes later would move Share under a finger. */}
        {picture !== null && (
          <Button variant="ghost" size="sm" className="hidden pointer-coarse:inline-flex" onClick={() => show('picture')} aria-haspopup="dialog">
            <ImageIcon /> Picture
          </Button>
        )}
      </div>

      <Dialog open={dialog.open} onOpenChange={open => setDialog(now => ({ ...now, open }))}>
        <DialogContent className={picture === null ? undefined : 'sm:max-w-210'}>
          <DialogHeader>
            <DialogTitle>{picture === null ? 'Nothing to share yet' : `Share your ${year}`}</DialogTitle>
            <DialogDescription>
              {picture === null
                ? `Nothing in your ${year} is public, and others only get to see what is. Change who can see an entry in its editor, and it counts here.`
                : hidden
                  ? 'Some of your year isn’t public. The pictures only have what everyone may see, so their numbers are lower than yours.'
                  : 'A message with the link for a chat, or the picture for anywhere else.'}
            </DialogDescription>
          </DialogHeader>
          {picture !== null && (
            <Contents
              first={dialog.first}
              file={made.data?.file}
              address={made.data?.address}
              error={made.isFetching ? null : made.error}
              retry={() => void made.refetch()}
              alt={`${username}’s ${year} on Medialog, as a picture`}
              message={message}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

const Contents = ({ first, file, address, error, retry, alt, message }: {
  first: 'message' | 'picture';
  file: File | undefined;
  /** Of the picture in this browser, for the window and the download. */
  address: string | undefined;
  error: { message: string } | null;
  retry: () => void;
  alt: string;
  /** Only known in the browser: the address in it is where the reader is. */
  message: () => string;
}) => {
  const copiesPictures = useAbility(canCopyPictures);
  const sharesFiles = useAbility(canShareFiles);

  const copy = async (what: 'Picture' | 'Message', write: () => Promise<void>) => {
    try {
      await write();
      toast.success(`${what} copied`);
    } catch {
      toast.error(what === 'Picture' ? 'It couldn’t be copied. Download it instead.' : 'It couldn’t be copied. Select the text and copy it.');
    }
  };
  const sharePicture = async () => {
    try {
      await navigator.share({ files: [file!] });
    } catch (error) {
      if (!isClosed(error)) toast.error('It couldn’t be shared. Copy or download it instead.');
    }
  };

  const messagePart = (
    <section key="message" className="flex flex-col gap-2">
      <SectionLabel>Message</SectionLabel>
      <p className="select-all rounded-field bg-overlay px-3 py-2.5 text-body wrap-anywhere">{message()}</p>
      <p className="text-small text-pretty text-fg-secondary">The link shows a picture of your year by itself in most chats.</p>
      <Button variant={first === 'message' ? 'default' : 'outline'} onClick={() => void copy('Message', () => navigator.clipboard.writeText(message()))}>
        <MessageSquareText /> Copy message
      </Button>
    </section>
  );
  // The first of these is the main one when the window was opened for the picture.
  const main = first === 'picture' ? (sharesFiles ? 'share' : copiesPictures ? 'copy' : 'download') : null;
  const variant = (which: typeof main) => (which === main ? 'default' : 'outline');
  const picturePart = (
    <section key="picture" className="flex flex-col gap-2">
      <SectionLabel>Picture</SectionLabel>
      {sharesFiles && (
        <Button variant={variant('share')} disabled={!file} onClick={() => void sharePicture()}>
          <Share /> Share picture
        </Button>
      )}
      {copiesPictures && (
        <Button
          variant={variant('copy')}
          disabled={!file}
          onClick={() => void copy('Picture', () => navigator.clipboard.write([new ClipboardItem({ 'image/png': file! })]))}
        >
          <Copy /> Copy picture
        </Button>
      )}
      {address ? (
        <Button asChild variant={variant('download')}>
          <a href={address} download={file!.name}>
            <Download /> Download PNG
          </a>
        </Button>
      ) : (
        <Button variant={variant('download')} disabled>
          <Download /> Download PNG
        </Button>
      )}
    </section>
  );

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
      <div className="flex min-w-0 flex-col gap-5 sm:justify-between">
        {first === 'message' ? [messagePart, picturePart] : [picturePart, messagePart]}
      </div>
    </div>
  );
};

export default ShareOwn;
