import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTranslator } from '../lib/i18n.js';
import { has } from './source-text.mjs';
import { appSource } from './app-source.mjs';

const social = readFileSync(new URL('../components/preview-social.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = readFileSync(new URL('../app/app-consistency.css', import.meta.url), 'utf8');

test('Friends page: avatar row, Lent and borrowed row, Invite card, no friend requests', () => {
  const friendsPage = social.slice(social.indexOf("{panel.kind === 'friends' && <>"), social.indexOf("{panel.kind === 'library' && <section"));
  assert.ok(friendsPage.length > 500);
  assert.ok(friendsPage.includes('className="social-avatar-row"') && friendsPage.includes("t('socialInvite')"));
  assert.ok(friendsPage.includes('className="social-invite-card"') && friendsPage.includes('onClick={shareProfile}'));
  assert.ok(friendsPage.includes('<LentBorrowedRow t={t} books={lentBorrowed}'));
  // The row's cards (and its See all page) name who has each book.
  assert.ok(has(social, "book.status==='lent'?`→${book.lent_to||t('lent')}`:`←${t('borrowed')}`") && social.includes("<FullPage title={t('socialLentBorrowed')}"));
  assert.ok(!friendsPage.includes('shownRequests') && !friendsPage.includes('state.sentRequests.map'), 'request lists only in the Inbox');
});

test('sent requests moved to the Inbox; incoming requests stay there', () => {
  // A row at the top of the Inbox that opens the list.
  const sent = social.indexOf('social-sent-requests'), incoming = social.indexOf("panel.kind === 'inbox' && shownRequests.length > 0");
  assert.ok(has(social, "panel.kind==='inbox'&&social.live&&state.sentRequests.length>0&&<detailsclassName=\"social-sectionsocial-requestssocial-sent-requests\"open={wideInbox||undefined}>"));
  assert.ok(sent > 0 && incoming > sent, 'sent requests come first');
  assert.ok(has(social, "panel.kind==='inbox'&&shownRequests.length>0"));
});

test('holding a friend opens the sheet with library visibility, View Library, Share books and Unfriend', () => {
  assert.ok(has(social, 'onContextMenu:event=>{event.preventDefault();setFriendMenu(id);}'));
  const sheet = social.slice(social.indexOf('className="social-friend-sheet"'), social.indexOf('{qr &&'));
  for (const needle of ["type:'privacy'", "t('socialViewLibrary')", "kind:'pick-book'", "type:'confirm-remove'"]) assert.ok(has(sheet, needle), needle);
  assert.ok(has(social, 'if(overlayClose.current)returnoverlayClose.current();'), 'Escape closes the sheet first');
  assert.ok(appSource().includes('onOpenBook={book => { social.close(); openBookDetail(book); }}'), 'one overlay at a time');
  assert.doesNotMatch(css.slice(css.indexOf('/* Friends page')), /backdrop-filter:\s*blur/);
});

test('Friends page strings exist in every language', () => {
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['socialSearchFriends', 'socialInvite', 'socialShowQr', 'socialLentBorrowed', 'socialInviteTitle', 'socialInviteBody']) assert.notEqual(t(key), key, `${language} ${key}`);
  }
});
