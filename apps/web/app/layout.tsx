import '@fontsource/marcellus';
import '@fontsource-variable/instrument-sans';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

// Some pages are built before the server knows its address, so the online one is the default.
const site =
  process.env.WEB_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  (process.env.NODE_ENV === 'production'
    ? 'https://addis-cupping.onrender.com'
    : 'http://localhost:3000');

export const metadata: Metadata = {
  // Full addresses for the picture that shows when somebody shares a link.
  metadataBase: new URL(site),
  title: { default: 'Addis Exporter cupping', template: '%s | Addis Exporter' },
  description: 'Blind coffee cupping and scoring for the Addis Exporter lab.',
  // Only invited people can use it, so search engines have nothing to show.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#1b100a' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
