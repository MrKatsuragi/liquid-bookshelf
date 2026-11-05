'use client';
import './globals.css';
import './app-consistency.css';
import CrashScreen from '@/components/crash-screen';

// Errors in the root layout replace the whole document, so this renders its own html/body.
export default function GlobalError({ error }) {
  return (
    <html lang="en">
      <body><CrashScreen error={error} /></body>
    </html>
  );
}
