import { socialBackendEnabled } from '@/lib/social/request';
import BookshelfApp from '@/components/bookshelf-app';

// The library (/) and readers' profiles (/u/…) share one app that stays loaded while you move
// between them, so switching pages is instant: no reload, the library stays in memory, and
// account settings, Friends, Inbox and Add Book open on either page.
// Browser harnesses set LIQUID_BOOKSHELF_HARNESS to render their fixture page on its own.
export default function ShellLayout({ children }) {
  if (process.env.LIQUID_BOOKSHELF_HARNESS === '1') return children;
  return (
    <BookshelfApp
      liveSocialEnabled={socialBackendEnabled(process.env, 'localhost')}
      hostedSocial={['preview', 'production'].includes(process.env.VERCEL_ENV)}
      discoveryDemo={process.env.VERCEL_ENV === 'preview' || process.env.NODE_ENV === 'development'}
      checklistPreview={process.env.VERCEL_ENV === 'preview'}
    >
      {children}
    </BookshelfApp>
  );
}
