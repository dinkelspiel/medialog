import { isTimeZone } from '@/lib/days';
import { MEDIA_TYPE_FILTERS_SETTING_NAME } from '@/lib/mediaTypeFilters';
import { Appearance, Theme } from '@/prisma/generated/enums';
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc';
import prisma from '@/server/db';
import { getSetting, setSetting, settingSchema } from '@/server/settings';
import { TRPCError } from '@trpc/server';
import z from 'zod';

export const settingsRouter = createTRPCRouter({
  getMediaTypeFilters: protectedProcedure.query(({ ctx }) => getSetting(ctx.user.id, MEDIA_TYPE_FILTERS_SETTING_NAME)),
  setMediaTypeFilters: protectedProcedure
    .input(settingSchema(MEDIA_TYPE_FILTERS_SETTING_NAME))
    .mutation(async ({ input, ctx }) => {
      await setSetting(ctx.user.id, MEDIA_TYPE_FILTERS_SETTING_NAME, input);
      return input;
    }),
  /** Who sees what you log from now on. */
  getDefaultVisibility: protectedProcedure.query(({ ctx }) => getSetting(ctx.user.id, 'defaultVisibility')),
  setDefaultVisibility: protectedProcedure
    .input(z.object({ visibility: settingSchema('defaultVisibility') }))
    .mutation(({ input, ctx }) => setSetting(ctx.user.id, 'defaultVisibility', input.visibility)),
  setAppearance: protectedProcedure
    .input(z.object({ appearance: z.enum(Appearance) }))
    .mutation(async ({ input, ctx }) => {
      await prisma.user.update({ data: { appearance: input.appearance }, where: { id: ctx.user.id } });
      return { appearance: input.appearance };
    }),
  setTheme: protectedProcedure
    .input(z.object({ theme: z.enum(Theme) }))
    .mutation(async ({ input, ctx }) => void (await prisma.user.update({ data: { theme: input.theme }, where: { id: ctx.user.id } }))),
  /** Told by the browser of an account that has none yet, and at every sign-in. */
  setTimeZone: protectedProcedure
    .input(z.object({ timeZone: z.string().refine(isTimeZone) }))
    .mutation(async ({ input, ctx }) => void (await prisma.user.update({ data: { timeZone: input.timeZone }, where: { id: ctx.user.id } }))),
  setShowMediaMetaIn: protectedProcedure
    .input(z.object({ iso_639_2: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const language = await prisma.language.findFirst({ where: { iso_639_2: input.iso_639_2 } });
      if (!language) throw new TRPCError({ code: 'BAD_REQUEST', message: 'There is no such language' });
      await prisma.user.update({ data: { showMediaMetaInId: language.id }, where: { id: ctx.user.id } });
    }),
  /** The languages that any title has a name in, each once. */
  getLanguages: protectedProcedure.query(async () => {
    const languages = await prisma.language.findMany({
      where: { iso_639_1: { not: null }, entryTranslations: { some: {} } },
      select: { name: true, iso_639_1: true, iso_639_2: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return [...new Map(languages.map(language => [language.iso_639_1, language])).values()];
  }),
});
