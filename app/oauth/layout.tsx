import BaseLayout from '@/components/layouts/base';
import { ReactNode } from 'react';
import { Toaster } from 'sonner';

const Layout = ({ children }: { children: ReactNode }) => (
  <BaseLayout>
    {children}
    <Toaster />
  </BaseLayout>
);

export default Layout;
