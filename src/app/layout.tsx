import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from '@/components/Providers';

export const metadata: Metadata = {
  title: { default: 'CinemaHub', template: '%s · CinemaHub' },
  description: 'Discover, track and explore film and television. Local-first, private, and built for New Zealand.',
  applicationName: 'CinemaHub',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'CinemaHub', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icon.svg', apple: '/icon-192.png' },
};

export const viewport: Viewport = { themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#0d0d10' }, { media: '(prefers-color-scheme: light)', color: '#f6f4ef' }], width: 'device-width', initialScale: 1, viewportFit: 'cover' };

// Applies the saved theme before first paint so there is no light/dark flash.
const themeScript = `try{var t=localStorage.getItem('cinemahub-theme');var d=t==='dark'||((!t||t==='system')&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light'}catch(e){document.documentElement.dataset.theme='dark'}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-NZ" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
