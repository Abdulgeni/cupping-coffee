import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const apiUrl = process.env.API_URL ?? 'http://127.0.0.1:4000';

// Development needs eval and a socket for its live changes, so it runs without this rule.
const contentRules = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  // Only for the container. It makes links between folders, which Windows does not allow.
  output: process.env.STANDALONE ? 'standalone' : undefined,
  outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  reactStrictMode: true,
  // The browser only talks to this site, so the API needs no open CORS rule.
  rewrites: async () => [
    { source: '/api/auth/:path*', destination: `${apiUrl}/api/auth/:path*` },
    { source: '/api/:path*', destination: `${apiUrl}/:path*` },
  ],
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ...(process.env.NODE_ENV === 'production'
          ? [{ key: 'Content-Security-Policy', value: contentRules }]
          : []),
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    },
  ],
};

export default config;
