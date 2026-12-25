import Logo from '@/components/icons/logo';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

/** The floating navigation: a dark island in both modes, as wide as what is in it, and as wide as the page on phones. */
const Header = ({ signedIn }: { signedIn: boolean }) => {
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

      {/* A light island, so the button is white on the dark bar. */}
      <div data-mode="light" className="flex md:ml-1">
        <Button asChild variant="outline">
          <Link href={signedIn ? '/dashboard' : '/auth/login'}>
            {signedIn ? 'Go to app' : 'Log in'}
          </Link>
        </Button>
      </div>

    </header>
  );
};

export default Header;
