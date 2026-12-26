'use client';

import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';

import { cn } from '@/lib/utils';

const Tabs = TabsPrimitive.Root;

/** A track with a raised slider that moves to the selected tab. Tabs share the width equally. */
const TabsList = ({
  className,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List>) => {
  const list = React.useRef<HTMLDivElement>(null);
  const [slider, setSlider] = React.useState<{ left: number; width: number }>();

  React.useLayoutEffect(() => {
    const element = list.current!;
    const measure = () => {
      const tab = element.querySelector<HTMLElement>('[data-state=active]');
      setSlider(
        tab ? { left: tab.offsetLeft, width: tab.offsetWidth } : undefined
      );
    };
    measure();
    const selected = new MutationObserver(measure);
    selected.observe(element, {
      subtree: true,
      attributeFilter: ['data-state'],
    });
    const size = new ResizeObserver(measure);
    size.observe(element);
    return () => {
      selected.disconnect();
      size.disconnect();
    };
  }, []);

  return (
    <TabsPrimitive.List
      ref={list}
      className={cn(
        'relative grid h-8.75 auto-cols-fr grid-flow-col items-stretch rounded-field bg-overlay p-0.75 text-fg-secondary pointer-coarse:h-11',
        className
      )}
      {...props}
    >
      {slider && (
        <span
          aria-hidden
          style={slider}
          className="absolute inset-y-0.75 rounded-[7px] bg-surface-raised shadow-1 transition-[left,width] duration-250 ease-out"
        />
      )}
      {children}
    </TabsPrimitive.List>
  );
};

const TabsTrigger = ({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) => (
  <TabsPrimitive.Trigger
    className={cn(
      'relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[7px] px-3 text-small font-medium -outline-offset-1 hover:text-fg disabled:pointer-events-none disabled:text-fg-disabled data-[state=active]:text-fg [&_svg]:size-4',
      className
    )}
    {...props}
  />
);

const TabsContent = (
  props: React.ComponentProps<typeof TabsPrimitive.Content>
) => <TabsPrimitive.Content {...props} />;

export { Tabs, TabsList, TabsTrigger, TabsContent };
