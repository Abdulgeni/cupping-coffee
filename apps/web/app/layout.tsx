import '@fontsource/marcellus';
import '@fontsource-variable/instrument-sans';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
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
