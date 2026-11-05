'use client';
import CrashScreen from '@/components/crash-screen';

// Errors in the root layout replace the whole document, so this renders its own html/body.
// No stylesheet imports here: importing the app's CSS from this file changed the order the
// stylesheets load in the production build (app-consistency.css must load last). The few
// styles the crash screen needs are inline.
export default function GlobalError({ error }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100dvh', background: '#1b2024', color: '#e5edec', fontFamily: 'system-ui, sans-serif' }}>
        <CrashScreen error={error} />
      </body>
    </html>
  );
}
