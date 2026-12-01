import { ReactNode } from 'react';
import { Toaster } from 'sonner';

// Pages another site shows in an iframe (see /api/v1/embed). Their own document: no sidebar, no cookie session.
const Layout = ({ children }: { children: ReactNode }) => (
  <html className="overflow-hidden">
    {/* Only the editor's own tab content scrolls, as in Medialog's dialog. */}
    <body className="h-dvh overflow-hidden bg-white font-geist">
      {children}
      <Toaster />
    </body>
  </html>
);

export default Layout;
