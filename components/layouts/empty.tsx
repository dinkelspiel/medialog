import { ReactNode } from 'react';
import BaseLayout from './base';

const EmptyLayout = ({ children }: { children: ReactNode }) => (
  <BaseLayout>{children}</BaseLayout>
);

export default EmptyLayout;
