import BookshelfApp from '@/components/bookshelf-app';

export default function Home() {
  const previewDiagnosticsEnabled = process.env.NODE_ENV === 'development' || process.env.VERCEL_ENV === 'preview';
  return <BookshelfApp previewDiagnosticsEnabled={previewDiagnosticsEnabled} />;
}
