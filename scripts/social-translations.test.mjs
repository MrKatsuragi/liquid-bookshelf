import test from 'node:test';
import assert from 'node:assert/strict';
import {createTranslator,dictionaries} from '../lib/i18n.js';
import {socialMessages,socialNoticeText} from '../lib/social/messages.js';
import {createSocialDemo,socialDemoReducer} from '../lib/social/preview.js';

test('every social and new tutorial phrase exists in all supported languages with matching interpolation',()=>{
 const keys=Object.keys(socialMessages.en).sort();
 for(const language of ['en','tr','de']) {
  assert.deepEqual(Object.keys(socialMessages[language]).sort(),keys);
  const t=createTranslator(language);
  for(const key of keys) {
   assert.ok(socialMessages[language][key].trim());
   const slots=value=>[...value.matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort();
   assert.deepEqual(slots(socialMessages[language][key]),slots(socialMessages.en[key]),key+' '+language);
   assert.equal(t(key),dictionaries[language][key]);
  }
 }
});
test('demo outcomes translate at render time without persisting locale or losing account isolation',()=>{
 const initial=createSocialDemo('reader');
 const accepted=socialDemoReducer(initial,{type:'accept',id:'share-0',books:[]});
 assert.equal(accepted.noticeMessage.key,'noticeAdded');
 assert.equal(accepted.noticeMessage.params.count,3);
 assert.match(socialNoticeText(accepted,createTranslator('tr')),/3 kitap/);
 assert.match(socialNoticeText(accepted,createTranslator('de')),/3 Bücher/);
 const duplicate=socialDemoReducer(initial,{type:'accept',id:'share-1',books:[initial.inbox[2].book]});
 assert.equal(socialNoticeText(duplicate,createTranslator('de')),'Bereits in deinem Regal.');
 const sent=socialDemoReducer(initial,{type:'share',friendId:'demo-bookworm',book:initial.inbox[0].book});
 assert.match(socialNoticeText(sent,createTranslator('tr')),/Bookworm/);
 assert.equal(socialDemoReducer(sent,{type:'clear-notice'}).noticeMessage,null);
 assert.equal(socialDemoReducer(sent,{type:'reset',ownerId:'other'}).noticeMessage,null);
 assert.equal(socialNoticeText({notice:'A service error'},createTranslator('tr')),'A service error');
});
