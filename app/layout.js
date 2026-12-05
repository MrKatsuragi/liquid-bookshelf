import './globals.css';
import './feedback.css';
import './book-experience.css';
import './social-preview.css';
import './app-consistency.css';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { Newsreader, Public_Sans } from 'next/font/google';

// Self-hosted at build time; latin-ext covers Turkish and German letters.
const displayFont = Newsreader({ subsets: ['latin', 'latin-ext'], axes: ['opsz'], style: ['normal', 'italic'], variable: '--font-newsreader', display: 'swap' });
const uiFont = Public_Sans({ subsets: ['latin', 'latin-ext'], variable: '--font-public-sans', display: 'swap' });

// Pages may draw behind the iPhone status bar and home indicator; layouts already pad with
// env(safe-area-inset-*), which is only non-zero with viewport-fit=cover.
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export const metadata = {
  title: 'Liquid Bookshelf',
  description: 'A private personal library powered by Supabase.',
  icons: {
    icon: '/liquid-bookshelf-icon.png',
    shortcut: '/liquid-bookshelf-icon.png',
    apple: '/liquid-bookshelf-icon.png',
  },
};

const themeScript = `
(() => {
  try {
    const key = 'liquid-bookshelf:theme';
    const preference = localStorage.getItem(key) || 'system';
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const resolved = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;
    document.documentElement.dataset.theme = preference;
    document.documentElement.dataset.resolvedTheme = resolved;
    document.documentElement.style.colorScheme = resolved;
  } catch {
    document.documentElement.dataset.theme = 'system';
  }
})();
`;

const supabaseOrigin = (() => {
  try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || '').origin; } catch { return ''; }
})();

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${displayFont.variable} ${uiFont.variable}`} suppressHydrationWarning>
      <head>
        {/* Open the connection to Supabase while the page is still loading, so sign-in
            checks and the first library request don't wait for DNS and TLS. */}
        {supabaseOrigin && <link rel="preconnect" href={supabaseOrigin} crossOrigin="anonymous" />}
        {supabaseOrigin && <link rel="dns-prefetch" href={supabaseOrigin} />}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      {/* status-bar-fill: Safari on iPhone tints the status bar from a fixed element at the top;
          this full-width strip in the page colour makes it the same black (or grey) on every page. */}
      <body><div className="status-bar-fill" aria-hidden="true" />{children}<SpeedInsights /></body>
    </html>
  );
}
