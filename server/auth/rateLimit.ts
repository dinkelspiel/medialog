import { TRPCError } from '@trpc/server';

/**
 * How often something may be tried, counted in memory: Medialog runs as one process, and a restart may forget. `use`
 * counts a try and says whether it is still allowed.
 */
type Window = { count: number; resetsAt: number };

export class RateLimit {
  private windows = new Map<string, Window>();

  constructor(
    private max: number,
    private windowMs: number
  ) {}

  private get(key: string): Window {
    const now = Date.now();
    const known = this.windows.get(key);
    if (known && known.resetsAt > now) return known;
    if (this.windows.size > 10_000) {
      for (const [k, w] of this.windows) if (w.resetsAt <= now) this.windows.delete(k);
      // Still full: someone sends a new key each time. Forget the oldest instead of growing for ever.
      if (this.windows.size > 10_000) this.windows.delete(this.windows.keys().next().value!);
    }
    const fresh = { count: 0, resetsAt: now + this.windowMs };
    this.windows.set(key, fresh);
    return fresh;
  }

  isUsedUp = (key: string) => this.get(key).count >= this.max;
  count = (key: string) => void this.get(key).count++;
  clear = (key: string) => void this.windows.delete(key);
  /** Takes back one try, which turned out fine. */
  giveBack = (key: string) => {
    const window = this.get(key);
    window.count = Math.max(0, window.count - 1);
  };

  /** Counts a try; throws when there were too many. */
  use(key: string, message = 'Too many attempts. Wait a few minutes and try again.') {
    if (this.isUsedUp(key)) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message });
    this.count(key);
  }
}

/**
 * The address a request came from. The proxy in front of Medialog adds the address it saw at the end of
 * X-Forwarded-For; everything before that was sent by the client and may be made up.
 */
export const clientAddress = (headers: Headers) =>
  headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || '127.0.0.1';

/** One key for everyone behind an address. A single connection has a whole /64 of IPv6 addresses to choose from. */
export const addressKey = (headers: Headers) => {
  const address = clientAddress(headers).toLowerCase();
  if (!address.includes(':') || address.startsWith('::ffff:')) return address;
  const [head = '', tail = ''] = address.split('::');
  const start = head.split(':').filter(Boolean);
  const end = tail.split(':').filter(Boolean);
  const zeros = address.includes('::') ? Array(Math.max(0, 8 - start.length - end.length)).fill('0') : [];
  return [...start, ...zeros, ...end].slice(0, 4).map(part => part.replace(/^0+(?=.)/, '')).join(':');
};
