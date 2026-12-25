import type { MetadataRoute } from 'next';

/** What a phone needs to put Medialog on its home screen. Nothing works offline, so there is no service worker. */
const manifest = (): MetadataRoute.Manifest => ({
  name: 'Medialog',
  short_name: 'Medialog',
  description: 'Log the films, series and books you watch and read, with friends.',
  start_url: '/dashboard',
  scope: '/',
  display: 'standalone',
  background_color: '#fafafa',
  theme_color: '#fafafa',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [
    { name: 'Discover', url: '/discover' },
    { name: 'Community', url: '/community/feed' },
  ],
});

export default manifest;
