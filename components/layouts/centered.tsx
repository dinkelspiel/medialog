import Logo from '@/components/icons/logo';
import Link from 'next/link';
import { ReactNode } from 'react';

/** One narrow column in the middle of a quiet page: sign-in, authorising an app, a page that doesn't exist. */
const CenteredLayout = ({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}) => (
  <main className="flex min-h-dvh items-center justify-center bg-surface-0 px-4 py-12">
    <div className="flex w-full max-w-90 flex-col gap-6">
      <div className="flex flex-col items-center gap-2 text-center">
        <Link href="/" aria-label="Medialog" className="mb-3 rounded-poster">
          <Logo />
        </Link>
        <h1 className="text-h3 font-semibold text-balance">{title}</h1>
        {description && (
          <p className="text-body text-pretty text-fg-secondary">
            {description}
          </p>
        )}
      </div>
      {children}
    </div>
  </main>
);

export default CenteredLayout;
