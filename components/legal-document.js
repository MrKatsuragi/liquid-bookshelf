import Link from 'next/link';
import { LEGAL_UPDATED } from '@/lib/legal';

// A plain, readable page for the Terms of Service and the Privacy Policy.
export default function LegalDocument({ title, intro, sections, otherHref, otherLabel }) {
  return (
    <main className="legal-page">
      <article className="legal-card">
        <Link href="/" className="legal-back">← Back to your library</Link>
        <h1>{title}</h1>
        <p className="legal-updated">Last updated {LEGAL_UPDATED}</p>
        {intro && <p>{intro}</p>}
        {sections.map(([heading, paragraphs]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            {paragraphs.map((text) => <p key={text.slice(0, 40)}>{text}</p>)}
          </section>
        ))}
        <p className="legal-other"><Link href={otherHref}>{otherLabel}</Link></p>
      </article>
    </main>
  );
}
