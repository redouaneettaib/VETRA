import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './globals.css';

async function resolvePublicOrigin(): Promise<string> {
  try {
    const hdrs = await headers();
    const rawHost =
      hdrs.get('x-forwarded-host') || hdrs.get('host') || '';
    const host = rawHost.split(',')[0]?.trim();
    if (host) {
      const rawProto = hdrs.get('x-forwarded-proto') || '';
      const forwardedProto = rawProto.split(',')[0]?.trim();
      const isLocal =
        host.startsWith('localhost') ||
        host.startsWith('127.0.0.1') ||
        host.startsWith('0.0.0.0');
      const proto = forwardedProto || (isLocal ? 'http' : 'https');
      return `${proto}://${host}`;
    }
  } catch {
    // Fallback during static build when headers() is unavailable
  }

  const railwayDomain = process.env.RAILWAY_PUBLIC_DOMAIN?.trim();
  if (railwayDomain) {
    return railwayDomain.startsWith('http')
      ? railwayDomain
      : `https://${railwayDomain}`;
  }
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || process.env.APP_URL?.trim();
  if (appUrl) {
    return appUrl.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export async function generateMetadata(): Promise<Metadata> {
  const origin = await resolvePublicOrigin();
  const title = 'e-Reporting | DCA — DPA & DPPA · ONSSA';
  const description =
    'Direction du Contrôle de l’Alimentation (DCA) — Plateforme e-Reporting multi-divisions DPA & DPPA (ONSSA)';
  const ogImageUrl = `${origin}/og-ereporting.png?v=5`;

  return {
    metadataBase: new URL(origin),
    title,
    description,
    icons: {
      icon: [
        { url: '/favicon.ico?v=5', type: 'image/x-icon' },
        { url: '/favicon-32x32.png?v=5', sizes: '32x32', type: 'image/png' },
        { url: '/favicon-192x192.png?v=5', sizes: '192x192', type: 'image/png' },
      ],
      shortcut: '/favicon.ico?v=5',
      apple: [{ url: '/apple-touch-icon.png?v=5', sizes: '180x180', type: 'image/png' }],
    },
    openGraph: {
      title,
      description,
      url: origin,
      siteName: 'e-Reporting · ONSSA',
      type: 'website',
      locale: 'fr_MA',
      images: [
        {
          url: ogImageUrl,
          secureUrl: ogImageUrl.startsWith('https://') ? ogImageUrl : undefined,
          type: 'image/png',
          width: 192,
          height: 192,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
