'use client';

import Logo from '@/components/icons/logo';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuthUser } from '../(app)/_components/AuthUserContext';

const links = [
  { href: '/blog', label: 'Blog' },
  { href: '/about', label: 'About' },
];

/** The floating navigation: a dark island in both modes, as wide as what is in it, and as wide as the page on phones. */
const Header = () => {
  const authUser = useAuthUser();
  const [open, setOpen] = useState(false);

  return (
    <header
      data-mode="dark"
      className="fixed inset-x-4 top-4 z-30 mx-auto flex items-center gap-1 rounded-control-lg border bg-surface-menu p-1 shadow-2 md:w-fit"
    >
      <Link
        href="/"
        aria-label="Medialog"
        className="mr-auto flex rounded-control-sm md:mr-2"
      >
        <Logo className="size-9 rounded-control-sm" />
      </Link>

      <nav aria-label="Main" className="hidden gap-1 md:flex">
        {links.map(link => (
          <Button key={link.label} asChild variant="ghost" className="text-fg">
            <Link href={link.href}>{link.label}</Link>
          </Button>
        ))}
      </nav>

      {/* A light island, so the button is white on the dark bar. */}
      <div data-mode="light" className="flex md:ml-1">
        <Button asChild variant="outline">
          <Link href={authUser ? '/dashboard' : '/auth/login'}>
            {authUser ? 'Go to app' : 'Sign in'}
          </Link>
        </Button>
      </div>

      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="text-fg md:hidden"
            aria-label="Menu"
          >
            {open ? <X /> : <Menu />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          alignOffset={-5}
          sideOffset={11}
          className="w-[calc(100dvw-2rem)] md:hidden"
        >
          {links.map(link => (
            <DropdownMenuItem key={link.label} asChild className="min-h-11 px-3">
              <Link href={link.href}>{link.label}</Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
};

export default Header;
