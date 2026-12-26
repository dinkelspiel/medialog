import * as React from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import { Search } from 'lucide-react';

import { cn } from '@/lib/utils';

const Command = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive>) => (
  <CommandPrimitive
    className={cn('flex size-full flex-col overflow-hidden', className)}
    {...props}
  />
);

const CommandInput = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input>) => (
  <div className="flex items-center gap-2 border-b border-line-faint px-3">
    <Search className="size-4 shrink-0 text-fg-tertiary" />
    <CommandPrimitive.Input
      className={cn(
        'h-10 w-full bg-transparent text-body outline-none disabled:text-fg-disabled',
        className
      )}
      {...props}
    />
  </div>
);

const CommandList = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.List>) => (
  <CommandPrimitive.List
    className={cn('max-h-72 overflow-y-auto overflow-x-hidden', className)}
    {...props}
  />
);

const CommandEmpty = (
  props: React.ComponentProps<typeof CommandPrimitive.Empty>
) => (
  <CommandPrimitive.Empty
    className="px-3 py-6 text-center text-small text-fg-secondary"
    {...props}
  />
);

const CommandGroup = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) => (
  <CommandPrimitive.Group
    className={cn(
      'p-1 **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-caption **:[[cmdk-group-heading]]:text-fg-tertiary',
      className
    )}
    {...props}
  />
);

const CommandSeparator = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Separator>) => (
  <CommandPrimitive.Separator
    className={cn('h-px bg-line-faint', className)}
    {...props}
  />
);

const CommandItem = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Item>) => (
  <CommandPrimitive.Item
    className={cn(
      'relative flex min-h-8 cursor-pointer select-none items-center gap-2 rounded-row px-2 text-body outline-none data-[disabled=true]:pointer-events-none data-[selected=true]:bg-overlay-strong data-[disabled=true]:text-fg-disabled pointer-coarse:min-h-11 [&_svg]:size-4 [&_svg]:shrink-0',
      className
    )}
    {...props}
  />
);

export {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
};
