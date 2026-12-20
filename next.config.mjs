import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

// Limit simultaneous build workers on small application hosts, and isolate the
// dev server output directory from production builds so concurrent dev requests
// never overwrite `.next` manifests while `next build` is running.
export default function nextConfig(phase) {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  const cspDirectives = [
    "default-src 'self'",
    // Next.js runtime hydration requires inline script/style allowances unless nonces are injected per-request.
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    isDev ? "frame-ancestors 'self' https://aistudio.google.com https://*.googleusercontent.com" : "frame-ancestors 'none'",
  ];
  if (!isDev) {
    cspDirectives.push('upgrade-insecure-requests');
  }

  const securityHeaders = [
    { key: 'Content-Security-Policy', value: cspDirectives.join('; ') },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    },
  ];

  if (!isDev) {
    securityHeaders.push(
      { key: 'X-Frame-Options', value: 'DENY' },
      {
        key: 'Strict-Transport-Security',
        value: 'max-age=31536000; includeSubDomains; preload',
      },
    );
  }

  return {
    distDir: isDev ? '.next-dev' : '.next',
    poweredByHeader: false,
    serverExternalPackages: [
      'exceljs',
      'unzipper',
      'pdf-lib',
      'pptxgenjs',
      'nodemailer',
    ],
    htmlLimitedBots: /.*/,
    experimental: { cpus: 2 },
    async headers() {
      return [
        {
          source: '/(.*)',
          headers: securityHeaders,
        },
      ];
    },
  };
}
