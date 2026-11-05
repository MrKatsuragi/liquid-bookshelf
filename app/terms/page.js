import LegalDocument from '@/components/legal-document';
import { termsSections } from '@/lib/legal';

export const metadata = { title: 'Terms of Service · Liquid Bookshelf' };

export default function TermsPage() {
  return <LegalDocument title="Terms of Service" intro="The short version: your library is yours and private, be kind, and we keep the service running as well as we can." sections={termsSections} otherHref="/privacy" otherLabel="Read the Privacy Policy" />;
}
