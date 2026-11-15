import Link from 'next/link';

// Public page about the app (no sign-in needed): what it does, how Google sign-in is used, legal links and contact.
// Google's sign-in branding check uses this as the app's home page.
export const metadata = {
  title: 'About · Liquid Bookshelf',
  description: 'Liquid Bookshelf is a free, private library for the books you own, borrow, lend and read.',
};

const sections = [
  ['What it does', [
    'Keep track of the books you own, borrow, lend and read. Add a book by searching for its title, author or ISBN, or by scanning its barcode, and Liquid Bookshelf fills in the details and the cover.',
    'Mark books read or unread, sort and filter your shelves, add tags and personal notes, and export your whole library whenever you like.',
  ]],
  ['Why you need an account', [
    'Your library is saved to your account, not just to one device. That way you can open it on your phone, tablet and computer, and no book is ever lost when you clear your browser or switch to a new phone or computer.',
    'Signing in also keeps your library private: only you, and the friends you choose, can see it.',
  ]],
  ['Private by default', [
    'Your library is yours. Nobody else sees it unless you choose to share it with a friend. Your reader profile only becomes public if you turn that on yourself.',
  ]],
  ['Reading with friends', [
    'Add friends by username, recommend books to each other, and decide for each friend whether they can browse your library.',
  ]],
  ['Signing in', [
    'You can create an account with an email address and password, or continue with Google.',
    'If you continue with Google, we receive only your name, email address and profile picture, and use them only to create your account and sign you in. Liquid Bookshelf does not post anything, read your Google data or contacts, or share your information with anyone.',
  ]],
  ['Free, with no ads and no tracking', [
    'Liquid Bookshelf is free to use. It shows no ads, does not track you, and never sells your data.',
  ]],
];

export default function AboutPage() {
  return (
    <main className="legal-page">
      <article className="legal-card">
        <Link href="/" className="legal-back">Open Liquid Bookshelf →</Link>
        <h1>Liquid Bookshelf</h1>
        <p>A free, private library for the books you own, borrow, lend and read.</p>
        {sections.map(([heading, paragraphs]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            {paragraphs.map((text) => <p key={text.slice(0, 40)}>{text}</p>)}
          </section>
        ))}
        <section>
          <h2>Contact</h2>
          <p>Questions or problems? Write to <a href="mailto:support@liquidbookshelf.com">support@liquidbookshelf.com</a>.</p>
        </section>
        <p className="legal-other">
          <Link href="/privacy">Privacy Policy</Link> · <Link href="/terms">Terms of Service</Link> · <Link href="/">Sign in or create an account</Link>
        </p>
      </article>
    </main>
  );
}
