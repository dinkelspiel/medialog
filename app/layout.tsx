import '@/styles/globals.css';
import { Metadata, Viewport } from 'next';
import { SettingsProvider } from './_components/SettingsContext';
import Providers from './providers';
import { getSettings } from './_components/settings';

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const settings = await getSettings();

  return (
    <SettingsProvider settings={settings}>
      <Providers>{children}</Providers>
    </SettingsProvider>
  );
}

export const viewport: Viewport = {
  initialScale: 1,
  width: 'device-width',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fafafa' },
    { media: '(prefers-color-scheme: dark)', color: '#1a1a1a' },
  ],
};

export const metadata: Metadata = {
  title: 'Medialog',
  description: 'Log the films, series and books you watch and read, with friends.',
  appleWebApp: { title: 'Medialog', capable: true },
};
