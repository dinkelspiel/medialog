import { cn } from '@/lib/utils';

/** A person's picture, or the first letter of their name. Its name stands beside it, so it says nothing itself. */
const UserAvatar = ({
  user,
  className,
}: {
  user: { id: number; username: string; avatar?: { hash: string } | null };
  /** Its size, `size-8` unless said otherwise, and the size of the letter. */
  className?: string;
}) => {
  const shape = cn('size-8 shrink-0 rounded-full text-small', className);
  if (user.avatar) {
    return (
      // Small, square and kept for good already: nothing for next/image to add.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/avatar/${user.id}/${user.avatar.hash}.webp`}
        alt=""
        loading="lazy"
        className={cn(shape, 'bg-overlay-strong object-cover')}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(shape, 'flex items-center justify-center bg-accent-tint font-semibold uppercase text-accent-fg')}
    >
      {user.username[0]}
    </span>
  );
};

export default UserAvatar;
