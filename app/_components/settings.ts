import { validateSessionToken } from '@/server/auth/validateSession';
import { Settings } from './SettingsContext';

/** How Medialog looks for this person. Visitors follow their device, and read English. */
export const getSettings = async (): Promise<Settings> => {
  const user = await validateSessionToken();
  return {
    theme: user?.theme ?? 'neutral',
    appearance: user?.appearance ?? 'system',
    language: user?.showMediaMetaIn ?? { name: 'English', iso_639_1: 'en', iso_639_2: 'eng' },
  };
};
export const getTheme = async () => (await getSettings()).theme;
export const getAppearance = async () => (await getSettings()).appearance;
