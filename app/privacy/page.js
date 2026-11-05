import LegalDocument from '@/components/legal-document';
import { privacySections } from '@/lib/legal';

export const metadata = { title: 'Privacy Policy · Liquid Bookshelf' };

export default function PrivacyPage() {
  return <LegalDocument title="Privacy Policy" intro="The short version: we only use your data to run Liquid Bookshelf for you. No ads, no tracking, and we never sell it." sections={privacySections} otherHref="/terms" otherLabel="Read the Terms of Service" />;
}
