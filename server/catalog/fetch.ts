/**
 * TMDB and Open Library over HTTP: a time limit, a second try, and errors that say which of them failed. Tests of the
 * whole app put their own answers at TMDB_URL and OPEN_LIBRARY_URL.
 */
export class SourceError extends Error {
  constructor(
    public source: 'TMDB' | 'Open Library',
    public status: number | null,
    detail: string
  ) {
    super(`${source} ${detail}`);
  }
}

const get = async <T>(source: SourceError['source'], url: string, headers: Record<string, string>, timeout: number): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { accept: 'application/json', ...headers }, signal: AbortSignal.timeout(timeout) });
      if (response.ok) return (await response.json()) as T;
      // Busy or broken for a moment; anything else would fail again.
      if (attempt < 3 && (response.status === 429 || response.status >= 500)) {
        await new Promise(done => setTimeout(done, attempt * 1000));
        continue;
      }
      throw new SourceError(source, response.status, `answered ${response.status}`);
    } catch (error) {
      if (error instanceof SourceError) throw error;
      if (attempt < 2) continue;
      throw new SourceError(source, null, 'could not be reached');
    }
  }
};

export const tmdb = <T>(path: string, params: Record<string, string> = {}, timeout = 15_000) => {
  const token = process.env.TMDB_ACCESS_TOKEN;
  if (!token) throw new SourceError('TMDB', null, 'needs TMDB_ACCESS_TOKEN');
  const query = new URLSearchParams({ language: 'en-US', ...params });
  return get<T>('TMDB', `${process.env.TMDB_URL || 'https://api.themoviedb.org/3'}/${path}?${query}`, { authorization: `Bearer ${token}` }, timeout);
};

export const openLibrary = <T>(path: string, params: Record<string, string> = {}, timeout = 30_000) => {
  const query = new URLSearchParams(params);
  return get<T>('Open Library', `${process.env.OPEN_LIBRARY_URL || 'https://openlibrary.org'}/${path}${query.size ? `?${query}` : ''}`, {}, timeout);
};

/** Runs `work` over a list, a few at a time. */
export const inParallel = async <T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> => {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await work(items[i]!);
      }
    })
  );
  return results;
};

const running = new Map<string, Promise<unknown>>();
/** Whoever asks for the same title while it is being imported gets the result of the first. */
export const once = <T>(key: string, work: () => Promise<T>): Promise<T> => {
  const known = running.get(key);
  if (known) return known as Promise<T>;
  const promise = work().finally(() => running.delete(key));
  running.set(key, promise);
  return promise;
};

const queues = new Map<string, Promise<unknown>>();
/** Lets one through at a time: two imports that look for the same new country would both add it. */
export const inTurn = <A extends unknown[], R>(queue: string, work: (...args: A) => Promise<R>) =>
  (...args: A): Promise<R> => {
    const turn = (queues.get(queue) ?? Promise.resolve()).then(() => work(...args));
    queues.set(queue, turn.catch(() => {}));
    return turn;
  };
