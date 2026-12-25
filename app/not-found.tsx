import BaseLayout from '@/components/layouts/base';
import CenteredLayout from '@/components/layouts/centered';
import { Button } from '@/components/ui/button';
import { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Page not found · Medialog' };

const NotFound = () => (
  <BaseLayout>
    <CenteredLayout
      title="This page doesn’t exist"
      description="The link may be old, or the page was removed."
    >
      <Button asChild size="lg">
        <Link href="/">Go to Medialog</Link>
      </Button>
    </CenteredLayout>
  </BaseLayout>
);

export default NotFound;
