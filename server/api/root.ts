import { createCallerFactory, createTRPCRouter } from '@/server/api/trpc';
import { accountRouter } from './routers/account';
import { authRouter } from './routers/auth';
import { communityRouter } from './routers/community';
import { dashboardRouter } from './routers/dashboard';
import { entriesRouter } from './routers/entries';
import { githubRouter } from './routers/github';
import { importRouter } from './routers/import';
import { listRouter } from './routers/list';
import { settingsRouter } from './routers/settings';
import { socialRouter } from './routers/social';
import { transferRouter } from './routers/transfer';
import { userEntryRouter } from './routers/userEntry';

export const appRouter = createTRPCRouter({
  account: accountRouter,
  auth: authRouter,
  community: communityRouter,
  dashboard: dashboardRouter,
  entries: entriesRouter,
  github: githubRouter,
  import: importRouter,
  list: listRouter,
  settings: settingsRouter,
  social: socialRouter,
  transfer: transferRouter,
  userEntry: userEntryRouter,
});

export type AppRouter = typeof appRouter;

/** Calls procedures on the server: from pages, API v1 and tests. */
export const createCaller = createCallerFactory(appRouter);
