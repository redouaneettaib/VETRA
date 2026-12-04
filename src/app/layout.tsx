import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'e-Reporting | DCA — DPA & DPPA · ONSSA',
  description:
    'Direction du Contrôle de l’Alimentation (DCA) — Plateforme e-Reporting multi-divisions DPA & DPPA (ONSSA)',
  icons: {
    icon: [
      { url: '/favicon-32x32.png?v=3', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-192x192.png?v=3', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/favicon.ico?v=3',
    apple: '/apple-touch-icon.png?v=3',
  },
  openGraph: {
    title: 'e-Reporting | DCA — DPA & DPPA · ONSSA',
    description:
      'Direction du Contrôle de l’Alimentation (DCA) — Plateforme e-Reporting multi-divisions DPA & DPPA (ONSSA)',
    type: 'website',
    locale: 'fr_MA',
    images: [
      {
        url: '/og-ereporting.png?v=3',
        width: 512,
        height: 512,
        alt: 'e-Reporting | DCA — DPA & DPPA · ONSSA',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'e-Reporting | DCA — DPA & DPPA · ONSSA',
    description:
      'Direction du Contrôle de l’Alimentation (DCA) — Plateforme e-Reporting multi-divisions DPA & DPPA (ONSSA)',
    images: ['/og-ereporting.png?v=3'],
  },
};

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
