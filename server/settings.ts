import { DEFAULT_MEDIA_TYPE_FILTERS, MEDIA_TYPE_FILTERS_SETTING_NAME } from '@/lib/mediaTypeFilters';
import type { Prisma } from '@/prisma/generated/client';
import prisma from '@/server/db';
import z from 'zod';

/** Settings kept by name in `UserSetting`, each with its shape and what it is until somebody changes it. */
const settings = {
  [MEDIA_TYPE_FILTERS_SETTING_NAME]: {
    schema: z.object({ movie: z.boolean(), book: z.boolean(), series: z.boolean() }),
    fallback: DEFAULT_MEDIA_TYPE_FILTERS,
  },
  defaultVisibility: { schema: z.enum(['public', 'friends', 'private']), fallback: 'public' as const },
};
type Settings = { [K in keyof typeof settings]: z.infer<(typeof settings)[K]['schema']> };

export const settingSchema = <K extends keyof Settings>(name: K) => settings[name].schema as unknown as z.ZodType<Settings[K], Settings[K]>;

export const getSetting = async <K extends keyof Settings>(
  userId: number | null | undefined,
  name: K,
  db: Prisma.TransactionClient = prisma
): Promise<Settings[K]> => {
  const { schema, fallback } = settings[name];
  if (!userId) return fallback as Settings[K];
  const row = await db.userSetting.findUnique({ where: { userId_name: { userId, name } } });
  if (!row) return fallback as Settings[K];
  try {
    return schema.parse(JSON.parse(row.value)) as Settings[K];
  } catch {
    return fallback as Settings[K];
  }
};

export const setSetting = async <K extends keyof Settings>(userId: number, name: K, value: Settings[K]) => {
  const data = { value: JSON.stringify(value) };
  await prisma.userSetting.upsert({
    where: { userId_name: { userId, name } },
    create: { userId, name, ...data },
    update: data,
  });
};
