import { ReactNode } from 'react';
import BaseLayout from './base';

const SidebarLayout = ({ children }: { children: ReactNode }) => (
  <BaseLayout>
    <div className="flex min-h-dvh">{children}</div>
  </BaseLayout>
);

export default SidebarLayout;
