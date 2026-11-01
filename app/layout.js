import './globals.css';
import './feedback.css';
import './book-experience.css';
import './social-preview.css';
import './app-consistency.css';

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

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
