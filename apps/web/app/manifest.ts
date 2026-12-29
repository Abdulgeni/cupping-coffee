import type { MetadataRoute } from 'next';

/** Lets a phone put the lab on its home screen with its own name and picture. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Addis Exporter cupping',
    short_name: 'Cupping',
    start_url: '/',
    display: 'standalone',
    background_color: '#1b100a',
    theme_color: '#1b100a',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
