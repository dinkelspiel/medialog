import { getDefaultWhereForTranslations } from '@/server/api/routers/dashboard_';
import type { SafeUser } from '@/server/auth/validateSession';
import type { Prisma } from '@/prisma/generated/client';

/** What a poster shows of a title, and nothing that it doesn't. */
export const posterSelect = (viewer: SafeUser) =>
  ({
    id: true,
    category: true,
    originalTitle: true,
    posterPath: true,
    releaseDate: true,
    length: true,
    translations: { ...getDefaultWhereForTranslations(viewer), select: { name: true }, take: 1 },
  }) satisfies Prisma.EntrySelect;
export type PosterEntry = Prisma.EntryGetPayload<{ select: ReturnType<typeof posterSelect> }>;
