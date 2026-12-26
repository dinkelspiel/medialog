import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Draws the picture of a year. It brings its own WebAssembly, which is better read from its own files.
  serverExternalPackages: ['satori'],

  images: {
    // Cache images for 1 year (browser will use cached version)
    minimumCacheTTL: 31536000,
    // Every poster lists its address in each of these. Sixteen sizes, Next's own number, made half of a page of posters.
    imageSizes: [96, 160, 256, 384],
    deviceSizes: [640, 1280, 2560],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "image.tmdb.org",
        port: "",
        pathname: "/t/p/**",
      },
      {
        protocol: "https",
        hostname: "covers.openlibrary.org",
        port: "",
        pathname: "/**",
      },
    ],
  },
  // The editor for other apps (see "Embedded editor" in the README) is made to be framed; its one-time ticket says for
  // whom. The proxy in front adds X-Frame-Options to everything, and frame-ancestors is what browsers follow when there
  // are both. Everything else stays out of frames.
  headers: async () => [
    { source: '/embed/:path*', headers: [{ key: 'Content-Security-Policy', value: 'frame-ancestors *' }] },
    { source: '/((?!embed/).*)', headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'self'" }] },
  ],
  poweredByHeader: false,
  rewrites: async () => {
    return [
      {
        source: '/@:username',
        destination: '/users/:username',
      },
      {
        source: '/@:username/lists/:listId',
        destination: '/users/:username/lists/:listId',
      },
      {
        source: '/@:username/watchlist',
        destination: '/users/:username/watchlist',
      },
      {
        source: '/@:username/log/:logId',
        destination: '/users/:username/log/:logId',
      },
      {
        source: '/@:username/year/:year',
        destination: '/users/:username/year/:year',
      },
    ];
  },
};

export default nextConfig;
