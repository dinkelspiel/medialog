'use client';

import { useEffect, useRef } from 'react';

/** Put the ref on an empty element after a list: `onLoadMore` is called when it is about to come into view. */
export const useInfiniteScroll = ({
  enabled,
  onLoadMore,
}: {
  enabled: boolean;
  onLoadMore: () => unknown;
}) => {
  const end = useRef<HTMLDivElement>(null);
  const load = useRef(onLoadMore);
  useEffect(() => {
    load.current = onLoadMore;
  });

  useEffect(() => {
    if (!enabled || !end.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void load.current();
      },
      { rootMargin: '0px 0px 600px 0px' }
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [enabled]);

  return end;
};
