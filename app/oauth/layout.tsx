import BaseLayout from '@/components/layouts/base';
import { ReactNode } from 'react';
import { Toaster } from '@/components/ui/sonner';

const Layout = ({ children }: { children: ReactNode }) => (
  <BaseLayout>
    {children}
    <Toaster />
  </BaseLayout>
);

export default Layout;
