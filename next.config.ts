import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image (Dockerfile); no node_modules needed at runtime.
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  // The emblem is on every page. Give changed artwork a new file name.
  headers: async () => [
    {
      source: '/brand/web/:file*',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000' }],
    },
  ],
};

export default nextConfig;
