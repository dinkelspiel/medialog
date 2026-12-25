/**
 * YOU PROBABLY DON'T NEED TO EDIT THIS FILE, UNLESS:
 * 1. You want to modify request context (see Part 1).
 * 2. You want to create a new middleware or type of procedure (see Part 3).
 *
 * TL;DR - This is where all the tRPC server stuff is created and plugged in. The pieces you will
 * need to use are documented accordingly near the end.
 */
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";

import { SafeUser, validateSessionTokenFromHeaders } from "../auth/validateSession";
import { EMBED_PROCEDURES, embedSessionFrom } from "../auth/embedSession";
import { NextApiRequest, NextApiResponse } from "next";

/**
 * 1. CONTEXT
 *
 * This section defines the "contexts" that are available in the backend API.
 *
 * These allow you to access things when processing a request, like the database, the session, etc.
 *
 * This helper generates the "internals" for a tRPC context. The API handler and RSC clients each
 * wrap this and provides the required context.
 *
 * @see https://trpc.io/docs/server/context
 */
export const createTRPCContext = async (opts: {
  headers: Headers,
  res: NextApiResponse,
  req: NextApiRequest,
  /** Whom API v1 calls for, once it has checked their token. Never set for a request that comes in over HTTP. */
  user?: NonNullable<SafeUser>,
}) => {
  return {
    ...opts,
  };
};

/**
 * 2. INITIALIZATION
 *
 * This is where the tRPC API is initialized, connecting the context and transformer. We also parse
 * ZodErrors so that you get typesafety on the frontend if your procedure fails due to validation
 * errors on the backend.
 */
const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
  // By default tRPC sends stack traces unless NODE_ENV is "production" where the server runs, which is easily forgotten.
  isDev: process.env.NODE_ENV === "development",
  errorFormatter({ shape, error }) {
    // What went wrong inside (a query, an address, a path) is for the log, not for whoever asked.
    const internal =
      error.code === "INTERNAL_SERVER_ERROR" && !(error.cause === undefined);
    return {
      ...shape,
      message: internal ? "Something went wrong. Try again in a moment." : shape.message,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

/**
 * Create a server-side caller.
 *
 * @see https://trpc.io/docs/server/server-side-calls
 */
export const createCallerFactory = t.createCallerFactory;

/**
 * 3. ROUTER & PROCEDURE (THE IMPORTANT BIT)
 *
 * These are the pieces you use to build your tRPC API. You should import these a lot in the
 * "/src/server/api/routers" directory.
 */

/**
 * This is how you create new routers and sub-routers in your tRPC API.
 *
 * @see https://trpc.io/docs/router
 */
export const createTRPCRouter = t.router;

/** Says in the log what is slow. */
const SLOW_MS = 500;
const timingMiddleware = t.middleware(async ({ next, path }) => {
  const start = Date.now();
  const result = await next();
  const took = Date.now() - start;
  if (took > SLOW_MS) console.log(`[TRPC] ${path} took ${took}ms to execute`);
  return result;
});

/**
 * Public (unauthenticated) procedure
 *
 * This is the base piece you use to build new queries and mutations on your tRPC API. It does not
 * guarantee that a user querying is authorized, but you can still access user session data if they
 * are logged in.
 */
export const publicProcedure = t.procedure.use(timingMiddleware);

export const protectedProcedure = t.procedure.use(timingMiddleware).use(async function (opts) {
  let user = opts.ctx.user ?? (await validateSessionTokenFromHeaders(opts.ctx.headers));

  if (!user && EMBED_PROCEDURES.includes(opts.path)) {
    const embed = await embedSessionFrom(opts.ctx.headers);
    if (embed && opts.path.startsWith("userEntry.")) {
      const input = (await opts.getRawInput()) as { userEntryId?: unknown; id?: { userEntryId?: unknown } } | undefined;
      if ((input?.userEntryId ?? input?.id?.userEntryId) !== embed.userEntryId) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
    }
    user = embed?.user ?? null;
  }

  if (!user) {
    throw new TRPCError({ code: 'UNAUTHORIZED' });
  }

  return opts.next({
    ctx: {
      user,
    },
  });
});
