import * as React from 'react';

import { cn } from '@/lib/utils';
import { fieldClasses } from './input';

export type TextareaProps = React.ComponentProps<'textarea'>;

const Textarea = ({ className, ...props }: TextareaProps) => (
  <textarea
    className={cn(fieldClasses, 'flex min-h-20 py-2', className)}
    {...props}
  />
);

export { Textarea };
