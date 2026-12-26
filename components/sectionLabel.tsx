import { cn } from '@/lib/utils';

/** The small label above a group of rows. */
const SectionLabel = ({ className, ...props }: React.ComponentProps<'div'>) => (
  <div
    className={cn(
      'font-mono text-caption uppercase text-fg-tertiary',
      className
    )}
    {...props}
  />
);

export default SectionLabel;
