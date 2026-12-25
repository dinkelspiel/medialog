'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { api } from '@/trpc/react';
import { useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import SubmitButton from '../submitButton';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import { useLibraryChanged } from '../useLibraryChanged';
import UserAvatar from '../userAvatar';
import { Account, fieldError, FieldError, Row, Section, WithAccount } from './parts';

const SIZE = 512;
const BIO_LENGTH = 160;

/** The middle square of a picture, as a small data URL: a photo of many megabytes is too much to send. */
const squarePicture = async (file: File) => {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  const draw = () =>
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  draw();
  let url = canvas.toDataURL('image/webp', 0.85);
  // A browser that can't write WebP hands back a PNG. JPEG has no transparency, which would turn black.
  if (!url.startsWith('data:image/webp')) {
    context.fillStyle = 'white';
    context.fillRect(0, 0, SIZE, SIZE);
    draw();
    url = canvas.toDataURL('image/jpeg', 0.85);
  }
  bitmap.close();
  return url;
};

const Picture = ({ account }: { account: Account }) => {
  const user = useAuthUser();
  const utils = api.useUtils();
  const changed = useLibraryChanged();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  /** What was just chosen, on screen before the server has it. */
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState<string>();

  const saved = async (message: string) => {
    await utils.account.get.invalidate();
    changed();
    toast.success(message);
  };
  const set = api.account.setAvatar.useMutation({
    onSuccess: () => saved('Picture saved'),
    onError: e => {
      setPreview(undefined);
      setError(fieldError(e, 'image') ?? e.message);
    },
  });
  const remove = api.account.removeAvatar.useMutation({
    onSuccess: () => {
      setPreview(undefined);
      return saved('Picture removed');
    },
    onError: e => setError(e.message),
  });

  const choose = async (file: File) => {
    setError(undefined);
    let image: string;
    try {
      image = await squarePicture(file);
    } catch {
      setError('That file can’t be read as a picture. Use a JPEG, PNG or WebP.');
      return;
    }
    setPreview(image);
    set.mutate({ image });
  };

  const hasPicture = !!account.avatar || !!preview;

  return (
    <Row name="Picture" description="Cut square from the middle." labelId={`${id}-name`}>
      <div role="group" aria-labelledby={`${id}-name`} className="flex w-full flex-col gap-2 sm:w-94">
        <div className="flex items-center gap-4">
          {preview ? (
            // A data URL out of this browser: nothing for next/image to add.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Your new picture" className="size-20 shrink-0 rounded-full bg-overlay-strong object-cover" />
          ) : (
            user && <UserAvatar user={{ ...user, avatar: account.avatar }} className="size-20 text-h3" />
          )}
          <div className="flex flex-wrap gap-2">
            <SubmitButton
              type="button"
              variant="outline"
              className="w-auto"
              isPending={set.isPending}
              aria-describedby={error ? `${id}-error` : undefined}
              onClick={() => input.current?.click()}
            >
              Choose a picture
            </SubmitButton>
            {hasPicture && (
              <SubmitButton
                type="button"
                variant="ghost"
                className="w-auto"
                isPending={remove.isPending}
                disabled={set.isPending}
                onClick={() => {
                  setError(undefined);
                  remove.mutate();
                }}
              >
                Remove
              </SubmitButton>
            )}
          </div>
          <input
            ref={input}
            type="file"
            accept="image/*"
            aria-label="Picture file"
            className="hidden"
            onChange={event => {
              const file = event.target.files?.[0];
              // So that the same file can be chosen again.
              event.target.value = '';
              if (file) void choose(file);
            }}
          />
        </div>
        <FieldError id={`${id}-error`}>{error}</FieldError>
      </div>
    </Row>
  );
};

const Bio = ({ account }: { account: Account }) => {
  const utils = api.useUtils();
  const changed = useLibraryChanged();
  const id = useId();
  const [bio, setBio] = useState(account.bio ?? '');
  const [error, setError] = useState<string>();

  const save = api.account.setBio.useMutation({
    onSuccess: async () => {
      await utils.account.get.invalidate();
      setBio(value => value.trim());
      changed();
      toast.success('Profile saved');
    },
    onError: e => setError(fieldError(e, 'bio') ?? e.message),
  });

  return (
    <Row name="About you" description="One line on your profile." labelId={`${id}-name`}>
      <form
        className="flex w-full flex-col gap-2 sm:w-94"
        onSubmit={event => {
          event.preventDefault();
          setError(undefined);
          save.mutate({ bio });
        }}
      >
        <Textarea
          aria-labelledby={`${id}-name`}
          aria-describedby={`${id}-count${error ? ` ${id}-error` : ''}`}
          aria-invalid={!!error}
          maxLength={BIO_LENGTH}
          rows={3}
          className="resize-none"
          value={bio}
          // It is one line on the profile, so Enter saves and doesn't break it.
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          onChange={event => {
            setError(undefined);
            setBio(event.target.value.replace(/[\r\n]+/g, ' '));
          }}
        />
        <FieldError id={`${id}-error`}>{error}</FieldError>
        <div className="flex items-center justify-between gap-3">
          <span id={`${id}-count`} className="text-small tabular-nums text-fg-tertiary">
            {bio.length} / {BIO_LENGTH}
            <span className="sr-only"> characters</span>
          </span>
          <SubmitButton
            type="submit"
            className="w-auto"
            isPending={save.isPending}
            disabled={bio.trim() === (account.bio ?? '')}
          >
            Save
          </SubmitButton>
        </div>
      </form>
    </Row>
  );
};

const Profile = () => {
  const user = useAuthUser();
  return (
    <Section title="Profile">
      <WithAccount>
        {account => (
          <>
            <Picture account={account} />
            <Bio account={account} />
          </>
        )}
      </WithAccount>
      {user && (
        <div className="pt-3">
          <Button asChild variant="link">
            {/* A whole new page: the window closes with it, also when this is the page under it. */}
            <a href={`/@${user.username}`}>See your profile</a>
          </Button>
        </div>
      )}
    </Section>
  );
};

export default Profile;
