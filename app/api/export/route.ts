import { validateSessionToken } from '@/server/auth/validateSession';
import { everythingOf, libraryOf, toCsv } from '@/server/transfer/export';

export const dynamic = 'force-dynamic';

/** Everything the signed-in person logged, as a file. */
export const GET = async (request: Request) => {
  const noStore = { 'Cache-Control': 'no-store' };
  const user = await validateSessionToken();
  if (!user) return new Response('Log in to export your library', { status: 401, headers: noStore });

  const format = new URL(request.url).searchParams.get('format') ?? 'json';
  if (format !== 'json' && format !== 'csv') {
    return new Response('The format is json or csv', { status: 400, headers: noStore });
  }
  const body = format === 'csv' ? toCsv(await libraryOf(user)) : JSON.stringify(await everythingOf(user), null, 2);
  const name = `medialog-${user.username.replace(/[^\w-]+/g, '') || 'library'}-${new Date().toISOString().slice(0, 10)}.${format}`;

  return new Response(body, {
    headers: {
      ...noStore,
      'Content-Type': `${format === 'csv' ? 'text/csv' : 'application/json'}; charset=utf-8`,
      'Content-Disposition': `attachment; filename="${name}"`,
    },
  });
};
