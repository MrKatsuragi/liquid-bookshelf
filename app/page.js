import {socialBackendEnabled} from '@/lib/social/request';
import BookshelfApp from '@/components/bookshelf-app';

export default function Home() {
  return <BookshelfApp liveSocialEnabled={socialBackendEnabled(process.env,'localhost')} hostedSocial={['preview', 'production'].includes(process.env.VERCEL_ENV)} discoveryDemo={process.env.VERCEL_ENV === 'preview' || process.env.NODE_ENV === 'development'} checklistPreview={process.env.VERCEL_ENV === 'preview'} />;
}
