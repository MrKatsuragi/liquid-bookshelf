import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { socialLastActivity } from '../lib/social/backend.js';
import { createTranslator } from '../lib/i18n.js';

const social = readFileSync(new URL('../components/preview-social.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/social-preview.css', import.meta.url), 'utf8');

test('last activity is the newest friendship or book share with each friend', () => {
  const friendships = [{ requester_user_id: 'me', recipient_user_id: 'a', created_at: '2026-01-01T00:00:00Z', accepted_at: '2026-01-02T00:00:00Z' },
    { requester_user_id: 'b', recipient_user_id: 'me', created_at: '2026-02-01T00:00:00Z', accepted_at: null }];
  const shares = [{ sender_user_id: 'a', recipient_user_id: 'me', created_at: '2026-03-01T00:00:00Z', responded_at: '2026-03-05T00:00:00Z' },
    { sender_user_id: 'me', recipient_user_id: 'b', created_at: '2026-02-10T00:00:00Z', responded_at: null }];
  assert.deepEqual(socialLastActivity('me', friendships, shares), { a: '2026-03-05T00:00:00Z', b: '2026-02-10T00:00:00Z' });
  assert.deepEqual(socialLastActivity('me', friendships, null), { a: '2026-01-02T00:00:00Z', b: '2026-02-01T00:00:00Z' });
});

test('Friends can be ordered by last activity or A–Z', () => {
  assert.ok(social.includes("[friendOrder,setFriendOrder]=useState('recent')"));
  assert.ok(social.includes("friendOrder==='recent'?(state.lastActivity?.[b.id]||'').localeCompare(state.lastActivity?.[a.id]||'')||byName(a,b):byName(a,b)"));
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['socialSortFriends', 'socialSortRecent', 'socialSortName', 'previous']) assert.notEqual(t(key), key, `${language} ${key}`);
  }
});

test('Ignore has an icon like Accept, and Inbox actions use the Book Detail button style', () => {
  assert.ok(social.includes("<button className=\"soft-button social-ignore\" disabled={Boolean(pending)} onClick={()=>run(`ignore-request:${id}`,{type:'ignore-request',id})}>{busyLabel(`ignore-request:${id}`,<X size={16}/>,"));
  assert.ok(social.includes("social-ignore\" disabled={Boolean(pending)} onClick={()=>run(`ignore:${item.id}`,{type:'ignore',id:item.id})}>"));
  assert.ok(!social.includes("className=\"danger-button\" onClick={()=>act({type:'ignore"));
  assert.ok(css.includes('.detail-actions .detail-delete, .social-row-actions .social-ignore {'));
  assert.ok(css.includes('.detail-actions .detail-read, .social-row-actions .social-accept {'));
});

test('waiting requests and books show a red badge, the hub Inbox card included', () => {
  assert.ok(css.includes('background:#c4554a; color:#fff;'));
  assert.ok(social.includes("<Bell/><strong>{t('socialInbox')}{social.count>0&&<span className=\"social-count\">{socialBadgeText(social.count)}</span>}</strong>"));
  // The toolbar Inbox is a bell only, with the count in its corner (9+ past nine).
  assert.ok(social.includes("<Bell size={19}/>{count>0&&<span className=\"social-count\" aria-hidden=\"true\">{socialBadgeText(count)}</span>}"));
  assert.ok(social.includes("export function socialBadgeText(count){return count>9?'9+':String(count)}"));
});

test('Share: circles open earlier or filled-in steps; Previous steps back, the header back leaves Share', () => {
  assert.ok(social.includes("stageReachable=stage=>stage==='book'||(selectedBooks.length>0&&(stage==='friend'||Boolean(selectedFriend)))"));
  assert.ok(social.includes('disabled={current||!stageReachable(stage)} onClick={()=>setShareStage(stage)}'));
  assert.ok(social.includes("{shareStageIndex>0&&<button type=\"button\" className=\"soft-button social-previous\""));
  assert.ok(social.includes('nested=state.panelStack.length>0;'));
});

test('other covers sit in the cover column, and a book without a cover gets a titled cloth cover', () => {
  const column = app.indexOf('<div className="editor-cover-column">'), fields = app.indexOf('<div className="selected-book-fields"', column);
  // Phones: the picker sits in the cover column; wider screens: a row right after the details grid.
  assert.ok(column > 0 && app.indexOf("{coverPicker('phone')}", column) > column && app.indexOf("{coverPicker('phone')}", column) < fields);
  assert.ok(app.indexOf("{coverPicker('wide')}") > fields);
  assert.ok(app.includes("const titled = full && !showImage && Boolean(book.title) && (coverUrl ? failedUrl === coverUrl : !image);"));
});

test('editor: Language, Media type and Year share a row on wide screens; covers run left to right', () => {
  const grid = app.slice(app.indexOf('<div className="metadata-grid">'), app.indexOf('{identifierMessage &&'));
  assert.ok(grid.includes("{t('year')}") && grid.includes("{t('mediaType')}"));
  assert.ok(grid.indexOf("{t('language')}") < grid.indexOf("{t('mediaType')}") && grid.indexOf("{t('mediaType')}") < grid.indexOf("{t('year')}"));
  const consistency = readFileSync(new URL('../app/app-consistency.css', import.meta.url), 'utf8');
  assert.ok(consistency.includes('.book-editor .metadata-grid > .field-third { grid-column: span 2; }'));
  assert.ok(consistency.includes('.cover-picker.picker-phone { display: none; }') && consistency.includes('.cover-picker.picker-wide { display: none; }'));
});

test('one heading style and one top-bar button style everywhere', () => {
  const consistency = readFileSync(new URL('../app/app-consistency.css', import.meta.url), 'utf8');
  assert.ok(consistency.includes(':where(h1, h2, h3, h4) { font-family: inherit; font-weight: 700; }'));
  assert.ok(consistency.includes(':is(.toolbar, .profile-topbar) :is(button, a) { font-family: inherit; font-weight: 700; }'));
  assert.ok(!/legal-card h1[^}]*Georgia/.test(consistency));
  assert.ok(!/font-weight:800/.test(consistency.slice(consistency.indexOf('/* Reader profile page'))));
});
