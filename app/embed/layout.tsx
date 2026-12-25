import { Toaster } from '@/components/ui/sonner';
import { fontVariables } from '@/lib/fonts';
import { ReactNode } from 'react';

// Pages another site shows in an iframe (see /api/v1/embed). Their own document: no sidebar, no cookie session. So who
// the user is comes with the page's ticket, and the page puts their theme and mode on <html> (see EmbedAppearance).
const Layout = ({ children }: { children: ReactNode }) => (
  <html
    lang="en"
    data-mode="system"
    className={`theme-neutral overflow-hidden ${fontVariables}`}
    suppressHydrationWarning
  >
    {/* Only the editor's own tab content scrolls, as in Medialog's dialog. */}
    <body className="h-dvh overflow-hidden">
      {children}
      <Toaster />
    </body>
  </html>
);

export default Layout;
