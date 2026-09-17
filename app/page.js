import BookshelfApp from '@/components/bookshelf-app';

export default function Home() {
  return <BookshelfApp discoveryDemo={process.env.VERCEL_ENV === 'preview' || process.env.NODE_ENV === 'development'} />;
}
