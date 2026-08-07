import './globals.css';

export const metadata = {
  title: 'Liquid Bookshelf',
  description: 'A private personal library powered by Supabase.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
