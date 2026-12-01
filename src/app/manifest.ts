import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CinemaHub', short_name: 'CinemaHub', description: 'Discover, track and explore film and television.',
    start_url: '/', scope: '/', display: 'standalone', orientation: 'any', background_color: '#0d0d10', theme_color: '#0d0d10', lang: 'en-NZ',
    categories: ['entertainment', 'lifestyle'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
    ],
    shortcuts: [{ name: 'What should I watch?', url: '/discover/watch' }, { name: 'My Library', url: '/library' }],
  };
}
