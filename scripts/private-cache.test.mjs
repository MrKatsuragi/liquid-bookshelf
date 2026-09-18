import test from 'node:test';
import assert from 'node:assert/strict';
import {cacheableBook,bookImageIdentity,changedBookIds,mergeLibraryManifest,imageIdentity,createPrivateLibraryCache} from '../lib/cache/private-library.js';
import {lockDailyBook} from '../lib/daily-book.js';
const books=[{id:'a',title:'Alpha',author:'Reader',updated_at:'v1',is_read:false},{id:'b',title:'Beta',author:'Reader',updated_at:'v1',is_read:false},{id:'c',title:'Gamma',author:'Reader',updated_at:'v1',is_read:true}];
test('daily lock survives unrelated add, edit, delete, filtering order and read-status changes',()=>{
  const today=lockDailyBook(books,'user','2026-09-18');
  for(const changed of [[...books,{id:'d',title:'New',author:'Reader'}],books.filter(book=>book.id===today.selected_book_id),books.map(book=>({...book,title:'Edited',is_read:true})),[...books].reverse()])
    assert.strictEqual(lockDailyBook(changed,'user','2026-09-18',today),today);
});
test('selected-book deletion chooses and locks a surviving replacement',()=>{
  const today=lockDailyBook(books,'user','2026-09-18');
  const remaining=books.filter(book=>book.id!==today.selected_book_id);
  const replacement=lockDailyBook(remaining,'user','2026-09-18',today);
  assert.notEqual(replacement.selected_book_id,today.selected_book_id);
  assert.strictEqual(lockDailyBook([...remaining,{id:'d',title:'New',author:'Reader'}],'user','2026-09-18',replacement),replacement);
});
test('tomorrow considers current library and avoids the actual stored previous ID when the unread pool permits',()=>{
  const previous=lockDailyBook(books,'user','2026-09-18');
  const tomorrow=lockDailyBook(books,'user','2026-09-19',previous,previous);
  assert.notEqual(tomorrow.selected_book_id,previous.selected_book_id);
  assert.equal(books.find(book=>book.id===tomorrow.selected_book_id).is_read,false);
  assert.equal(lockDailyBook([{id:'new',title:'New',author:'Reader'}],'user','2026-09-19',previous,previous).selected_book_id,'new');
});
test('unread-only selection wins over repeat avoidance; all-read and empty fallbacks work',()=>{
  const pool=books.map(book=>({...book,is_read:book.id!=='a'}));
  assert.equal(lockDailyBook(pool,'user','2026-09-19',null,{user_id:'user',selected_book_id:'a'}).selected_book_id,'a');
  assert.ok(lockDailyBook(books.map(book=>({...book,is_read:true})),'user','2026-09-19'));
  assert.equal(lockDailyBook([],'user','2026-09-19'),null);
  assert.equal(lockDailyBook(books,null,'2026-09-19'),null);
});
test('daily locks cannot be reused across users or local dates',()=>{
  const other={user_id:'other',local_date:'2026-09-19',selected_book_id:'c'};
  assert.notEqual(lockDailyBook(books,'user','2026-09-19',other).selected_book_id,'c');
});
test('unchanged manifest fetches no full rows; versions/new IDs/cover changes select only affected rows',()=>{
  assert.deepEqual(changedBookIds(books,books),[]);
  assert.deepEqual(changedBookIds(books,[{...books[0],updated_at:'v2'},books[1],{id:'new',updated_at:'v1'}]),['a','new']);
  assert.deepEqual(changedBookIds(books,[{...books[0],cover_path:'new-path'}]),['a']);
});
test('server IDs remove deleted cache rows and changed tag/category names update without full book rows',()=>{
  const result=mergeLibraryManifest(books,[],[{...books[1],book_tags:[{tag_id:'tag'}],book_categories:[{category_id:'cat'}]}],[{id:'tag',name:'Renamed'}],[{id:'cat',name:'Category'}]);
  assert.deepEqual(result.map(book=>book.id),['b']);
  assert.equal(result[0].tags[0].name,'Renamed');assert.equal(result[0].categories[0].name,'Category');
});
test('persistent metadata excludes signed display URLs, auth secrets and dynamic social/private admin data',()=>{
  const sanitized=cacheableBook({...books[0],cover_display_url:'signed-token',access_token:'secret',admin_notes:'private',comments:['dynamic']});
  assert.deepEqual(sanitized,books[0]);
});
test('image identity isolates accounts and cover versions without signed URL identity',()=>{
  assert.notEqual(imageIdentity('a','covers','path','v1'),imageIdentity('b','covers','path','v1'));
  assert.notEqual(imageIdentity('a','covers','path','v1'),imageIdentity('a','covers','path','v2'));
});
test('no auth or unavailable IndexedDB cannot expose cache or break the normal fallback',async()=>{
  let signs=0;
  const denied=createPrivateLibraryCache('user',()=>false);
  assert.equal(await denied.readLibrary(),null);assert.equal(await denied.saveLibrary(books,[],[]),false);
  assert.equal(await denied.resolveImage('covers','path','v1',()=>{signs++;return 'signed'}),'');assert.equal(signs,0);
  const allowed=createPrivateLibraryCache('user',()=>true);
  assert.equal(await allowed.readLibrary(),null);
  assert.equal(await allowed.resolveImage('covers','path','v1',async()=>{signs++;return 'signed'}),'signed');assert.equal(signs,1);
});

test('image descriptors cache saved private/public covers but exclude signed and temporary preview URLs',()=>{
  assert.deepEqual(bookImageIdentity({cover_path:'user/private.png'}),{bucket:'book-covers',path:'user/private.png',version:'path-v1'});
  assert.deepEqual(bookImageIdentity({cover_url:'https://covers.openlibrary.org/b/id/12-L.jpg'}),{bucket:'external-covers',path:'https://covers.openlibrary.org/b/id/12-L.jpg',version:'path-v1'});
  assert.equal(bookImageIdentity({cover_url:'https://project.supabase.co/storage/v1/object/sign/book-covers/x?token=secret'}),null);
  assert.equal(bookImageIdentity({cover_path:'user/x',coverPreviewUrl:'blob:temporary'}),null);
  assert.equal(bookImageIdentity({cover_path:'user/x',removeCover:true}),null);
});
test('persisted metadata cannot contain legacy signed private cover URLs',()=>{
  const value=cacheableBook({id:'a',title:'A',cover_url:'https://project.supabase.co/storage/v1/object/sign/book-covers/x?token=secret'});
  assert.equal('cover_url' in value,false);
});
