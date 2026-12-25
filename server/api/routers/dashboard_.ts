/** The name of a title in the language of the person looking, or its original one. */
export const getUserTitleFromEntry = (entry: {
  originalTitle: string;
  translations: { name: string }[];
}) => entry.translations[0]?.name || entry.originalTitle;

/**
 * The translations of a title for one person: English unless they chose another language. By its code of two letters,
 * since some languages are in the table twice and translations hang on one of the two.
 */
export const getDefaultWhereForTranslations = (
  user: { showMediaMetaIn: { id: number; iso_639_1: string | null } | null } | null | undefined
) => {
  const language = user?.showMediaMetaIn;
  return {
    where: {
      language:
        language && !language.iso_639_1
          ? { id: language.id }
          : { iso_639_1: language?.iso_639_1 ?? 'en' },
    },
    orderBy: { id: 'asc' as const },
  };
};
