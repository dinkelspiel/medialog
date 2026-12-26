import { getAppearance, getTheme } from '@/app/_components/settings';
import { fontVariables } from '@/lib/fonts';
import { cn } from '@/lib/utils';
import { ReactNode } from 'react';

/**
 * The document of every route group. The theme and the mode sit on <html>, so dialogs, menus and toasts, which render
 * directly in <body>, have them too. styles/themes.css does the rest without a script, so the first paint is right.
 */
const BaseLayout = async ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => {
  const [theme, appearance] = await Promise.all([getTheme(), getAppearance()]);

  return (
    <html
      lang="en"
      data-mode={appearance}
      className={cn(`theme-${theme}`, fontVariables)}
    >
      <body className={cn('min-h-dvh', className)}>{children}</body>
    </html>
  );
};

export default BaseLayout;
