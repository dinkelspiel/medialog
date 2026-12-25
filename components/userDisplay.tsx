'use client';

import { User } from '@/prisma/generated/browser';
import React from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import Logo from './icons/logo';
import { LogOut, User as UserIcon } from 'lucide-react';
import { logout } from '@/server/auth/logout';
import Link from 'next/link';

const UserDisplay = ({ user }: { user: User }) => {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>
        <div className="flex gap-x-3">
          <Logo className="size-10" />
          <div className="flex flex-col items-start justify-center pb-px">
            <div className="text-small text-fg-secondary">Medialog</div>
            <div className="text-body font-semibold">@{user.username}</div>
          </div>
        </div>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <Link href={`/@${user.username}`}>
          <DropdownMenuItem>
            <UserIcon className="size-4" />
            Go to profile
          </DropdownMenuItem>
        </Link>
        <DropdownMenuSeparator />
        <form action={logout} className="w-full">
          <button type="submit" className="w-full">
            <DropdownMenuItem>
              <LogOut className="size-4" />
              Log out
            </DropdownMenuItem>
          </button>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default UserDisplay;
