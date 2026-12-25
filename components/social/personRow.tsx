import Link from 'next/link';
import { ReactNode } from 'react';
import UserAvatar from '../userAvatar';
import FollowButton from './followButton';

/** Somebody in a list of people: who they are, a line about them, and following them. */
const PersonRow = ({
  person,
  detail,
}: {
  person: { id: number; username: string; avatar: { hash: string } | null; bio: string; followed: boolean };
  detail?: ReactNode;
}) => (
  <li className="flex min-h-14 items-center gap-3 border-b border-line-faint py-2 last:border-b-0">
    <Link href={`/@${person.username}`} className="group flex min-w-0 flex-1 items-center gap-3 rounded-row">
      <UserAvatar user={person} className="size-9" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium group-hover:underline">{person.username}</span>
        {(person.bio || detail) && (
          <span className="truncate text-small text-fg-secondary">{person.bio || detail}</span>
        )}
      </span>
    </Link>
    <FollowButton user={person} followed={person.followed} />
  </li>
);

export default PersonRow;
