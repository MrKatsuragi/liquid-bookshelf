import {isSocialImageUrl,socialImageUrl} from '../social/assets.js';
import {makeCoverThumbnail} from '../ui/cover-thumbnail.js';
export const LIQUID_BOOKSHELF_CACHE_VERSION = 1;
export const CACHE_DATABASE = 'liquid-bookshelf-cache';
const fields = ['id','user_id','title','author','cover_url','cover_path','cover_version','cover_updated_at','language','publisher','publication_year','isbn','barcode','media_type','series','issue_number','status','is_read','lent_to','recommendation_source','social_cover_url','social_cover_version','created_at','updated_at','tags','categories'];
const privateSignedUrl = value => /\/storage\/v1\/object\/sign\/|[?&](token|signature|x-amz-signature)=/i.test(String(value || ''));
export function cacheableBook(book) {
  const value = Object.fromEntries(fields.filter(key => key in book).map(key => [key, book[key]]));
  if (privateSignedUrl(value.cover_url)) delete value.cover_url;
  if(value.social_cover_url&&!isSocialImageUrl(value.social_cover_url)){delete value.social_cover_url;delete value.social_cover_version;}
  return value;
}
export function changedBookIds(cached, manifest) {
  const byId = new Map(cached.map(book => [book.id, book]));
  return manifest.filter(row => {
    const book = byId.get(row.id);
    return !book || !row.updated_at || book.updated_at !== row.updated_at
      || (book.cover_path || '') !== (row.cover_path || '') || (book.cover_url || '') !== (row.cover_url || '');
  }).map(row => row.id);
}
export function mergeLibraryManifest(cached, fetched, manifest, tags, categories) {
  const byId = new Map([...cached, ...fetched].map(book => [book.id, book]));
  const tagMap = new Map(tags.map(tag => [tag.id, tag]));
  const categoryMap = new Map(categories.map(category => [category.id, category]));
  return manifest.filter(row=>byId.has(row.id)).map(row => ({ ...byId.get(row.id),
    tags: (row.book_tags || []).map(link => tagMap.get(link.tag_id)).filter(Boolean),
    categories: (row.book_categories || []).map(link => categoryMap.get(link.category_id)).filter(Boolean),
  })).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}
export function imageIdentity(userId, bucket, path, version = 'path-v1') {
  return JSON.stringify([userId, bucket, path, version]);
}
// A cover's small copy is cached beside the full image under its own version suffix.
export const thumbnailVersion = version => `${version}:thumb`;
// Full images plus their thumbnails for a 685-book library, still bounded by total size.
const MAX_IMAGE_ROWS = 1500;
export function coverVersion(book) { return book.cover_version || book.social_cover_version || book.cover_updated_at || (book.recommendation_source==='friend'&&!book.cover_path&&!book.cover_url?book.updated_at:null) || 'path-v1'; }
export function bookImageIdentity(book) {
  if (book.removeCover || book.coverPreviewUrl) return null;
  if (book.cover_path) return {bucket:'book-covers',path:book.cover_path,version:coverVersion(book)};
  const path = book.cover_url || book.social_cover_url || (book.recommendation_source==='friend'?socialImageUrl({kind:'accepted',target:book.id}):'');
  if(isSocialImageUrl(path))return {bucket:'social-images',path,version:coverVersion(book)};
  if (!/^(https?:\/\/|\/[^/])/i.test(path) || privateSignedUrl(path)) return null;
  return {bucket:'external-covers',path,version:coverVersion(book)};
}

let database;
async function openDatabase() {
  if (typeof indexedDB === 'undefined') return null;
  if (!database) database = new Promise(resolve => {
    const request = indexedDB.open(CACHE_DATABASE, LIQUID_BOOKSHELF_CACHE_VERSION);
    const timer = setTimeout(() => resolve(null), 3000);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of ['books','library','images','daily']) {
        if(db.objectStoreNames.contains(name)) db.deleteObjectStore(name);
        const store = db.createObjectStore(name, { keyPath: 'key' });
        store.createIndex('user', 'userId');
      }
    };
    request.onsuccess = () => { clearTimeout(timer); const db = request.result; db.onversionchange = () => { db.close(); database = null; }; resolve(db); };
    request.onerror = request.onblocked = () => { clearTimeout(timer); resolve(null); };
  });
  try { return await database; } catch { database = null; return null; }
}
async function transaction(names, mode, action) {
  try {
    const db = await openDatabase();
    if (!db) return null;
    return await new Promise(resolve => {
      const tx = db.transaction(names, mode);
      let value = true;
      const result = next => { value = next; };
      tx.oncomplete = () => resolve(value);
      tx.onabort = tx.onerror = () => resolve(null);
      action(tx, result);
    });
  } catch { return null; }
}

// A scope can be created only after auth.getUser validates this UUID. Every
// operation rechecks the live auth generation, including after asynchronous work.
export function createPrivateLibraryCache(userId, isAuthorized) {
  let epoch = 0;
  const urls = new Map(), pending = new Map();
  const metrics = { fullRowsFetched:0, manifestRows:0, signedUrlsGenerated:0, imageDownloads:0, imageHits:0 };
  const allowed = () => Boolean(userId && isAuthorized());
  async function read(store, key) {
    if (!allowed()) return null;
    const value = await transaction([store], 'readonly', (tx, result) => {
      tx.objectStore(store).get(key).onsuccess = event => result(event.target.result || null);
    });
    return allowed() ? value : null;
  }
  async function readLibrary() {
    if (!allowed()) return null;
    const value = await transaction(['books','library'], 'readonly', (tx, result) => {
      let books, state;
      const complete = () => {
        if (!books || state === undefined) return;
        const valid = state?.value?.version === LIQUID_BOOKSHELF_CACHE_VERSION
          && Array.isArray(state.value.tags) && Array.isArray(state.value.categories)
          && books.every(row => row.value && typeof row.value.id === 'string'
            && typeof row.value.title === 'string' && typeof row.value.author === 'string');
        result(valid ? { books: books.map(row => row.value), ...state.value } : null);
      };
      tx.objectStore('books').index('user').getAll(userId).onsuccess = event => { books = event.target.result; complete(); };
      tx.objectStore('library').get(userId).onsuccess = event => { state = event.target.result || null; complete(); };
    });
    return allowed() ? value : null;
  }
  async function saveLibrary(books, tags, categories) {
    const writingEpoch = epoch;
    if (!allowed()) return false;
    return transaction(['books','library'], 'readwrite', tx => {
      const store = tx.objectStore('books');
      store.index('user').getAll(userId).onsuccess = event => {
        if (!allowed() || writingEpoch !== epoch) { tx.abort(); return; }
        const old = new Map(event.target.result.map(row => [row.value.id, row]));
        for (const book of books) {
          const value = cacheableBook(book);
          if (JSON.stringify(old.get(book.id)?.value) !== JSON.stringify(value)) store.put({key:[userId,book.id], userId, value});
          old.delete(book.id);
        }
        for (const row of old.values()) store.delete(row.key);
        tx.objectStore('library').put({key:userId,userId,value:{tags,categories,syncedAt:Date.now(),version:LIQUID_BOOKSHELF_CACHE_VERSION}});
      };
    });
  }
  async function getDaily(date) { return (await read('daily', [userId,date]))?.value || null; }
  async function saveDaily(value) {
    if (!allowed()) return false;
    return transaction(['daily'], 'readwrite', tx => {
      const store = tx.objectStore('daily');
      store.index('user').getAll(userId).onsuccess = event => {
        if (!allowed()) {tx.abort();return;}
        const previous = new Date(`${value.local_date}T12:00:00`);previous.setDate(previous.getDate()-1);
        const cutoff = `${previous.getFullYear()}-${String(previous.getMonth()+1).padStart(2,'0')}-${String(previous.getDate()).padStart(2,'0')}`;
        for(const row of event.target.result) if(row.value.local_date < cutoff) store.delete(row.key);
        store.put({key:[userId,value.local_date],userId,value});
      };
    });
  }
  // The small copy of a cover (see lib/ui/cover-thumbnail.js): cached thumbnail, else made
  // once from the cached full image. When the full image could not be stored (no IndexedDB,
  // quota, or a browser that refuses image blobs) the copy is made from the download itself
  // and kept in memory for the session, so cards never fall back to full-size images just
  // because storage failed. Falls back to the full image only when no copy can be made.
  async function resolveThumbnail(bucket, path, version, resolveUrl) {
    if (!allowed()) return '';
    const key = imageIdentity(userId,bucket,path,thumbnailVersion(version));
    if (urls.has(key)) return urls.get(key);
    if (pending.has(key)) return pending.get(key);
    const readingEpoch = epoch;
    const job = (async () => {
      const entry = await read('images',key);
      if (!allowed() || epoch !== readingEpoch) return '';
      if (entry?.blob instanceof Blob && entry.blob.size) {metrics.imageHits++;const url=URL.createObjectURL(entry.blob);urls.set(key,url);return url;}
      const full = await resolveImage(bucket,path,version,resolveUrl);
      if (!full || !allowed() || epoch !== readingEpoch) return full;
      try {
        // A stored full image is read locally; an unstored one is fetched again, which the
        // browser's HTTP cache normally answers without another download.
        const source = await fetch(full, full.startsWith('blob:') ? undefined : {credentials:bucket==='social-images'&&isSocialImageUrl(full)?'same-origin':'omit'});
        if (!source.ok) return full;
        const thumb = await makeCoverThumbnail(await source.blob());
        if (!thumb?.size || !allowed() || epoch !== readingEpoch) return full;
        await transaction(['images'],'readwrite', tx => {
          if (!allowed() || epoch !== readingEpoch) {tx.abort();return;}
          tx.objectStore('images').put({key,userId,bucket,path,version:thumbnailVersion(version),blob:thumb,size:thumb.size,touched:Date.now()});
        });
        if (!allowed() || epoch !== readingEpoch) return '';
        const url=URL.createObjectURL(thumb);urls.set(key,url);return url;
      } catch {return full;}
    })();
    pending.set(key,job);
    try {return await job;} finally {pending.delete(key);}
  }
  async function resolveImage(bucket, path, version, resolveUrl, {thumbnail = false} = {}) {
    if (thumbnail) return resolveThumbnail(bucket, path, version, resolveUrl);
    if (!allowed()) return '';
    const key = imageIdentity(userId,bucket,path,version);
    if (urls.has(key)) return urls.get(key);
    if (pending.has(key)) return pending.get(key);
    const readingEpoch = epoch;
    const job = (async () => {
      const entry = await read('images',key);
      if (!allowed() || epoch !== readingEpoch) return '';
      if (entry?.blob instanceof Blob && entry.blob.size) {metrics.imageHits++;const url=URL.createObjectURL(entry.blob);urls.set(key,url);return url;}
      if(!['external-covers','social-images'].includes(bucket))metrics.signedUrlsGenerated++;
      const remote = await resolveUrl();
      if (!remote || !allowed() || epoch !== readingEpoch) return '';
      // Storage restrictions/quota failures retain the existing signed image flow.
      if (!await openDatabase()) return remote;
      try {
        metrics.imageDownloads++;
        const response = await fetch(remote, {credentials:bucket==='social-images'&&isSocialImageUrl(remote)?'same-origin':'omit'});
        if (!response.ok) return remote;
        const blob = await response.blob();
        if (!allowed() || epoch !== readingEpoch) return '';
        if (!blob.type.startsWith('image/') || !blob.size || blob.size > 12*1024*1024) return remote;
        const saved = await transaction(['images'],'readwrite', tx => {
          if (!allowed() || epoch !== readingEpoch) {tx.abort();return;}
          const store = tx.objectStore('images');
          store.put({key,userId,bucket,path,version,blob,size:blob.size,touched:Date.now()});
          // Bound each write, including a long scroll through a large library.
          store.index('user').getAll(userId).onsuccess = event => {
            if (!allowed() || epoch !== readingEpoch) {tx.abort();return;}
            const rows = event.target.result.sort((a,b)=>a.touched-b.touched);
            let total = rows.reduce((sum,row)=>sum+row.size,0);
            while (total > 150*1024*1024 || rows.length > MAX_IMAGE_ROWS) {
              const oldest = rows.shift();total -= oldest.size;store.delete(oldest.key);
            }
          };
        });
        if (!allowed() || epoch !== readingEpoch) return '';
        if (!saved) return remote;
        const url=URL.createObjectURL(blob);urls.set(key,url);return url;
      } catch {return allowed() && epoch === readingEpoch ? remote : '';}
    })();
    pending.set(key,job);
    try {return await job;} finally {pending.delete(key);}
  }
  async function pruneImages(activeCovers, avatarPath) {
    if (!allowed()) return;
    const active = new Set(activeCovers.map(bookImageIdentity).filter(Boolean).flatMap(image=>[imageIdentity(userId,image.bucket,image.path,image.version),imageIdentity(userId,image.bucket,image.path,thumbnailVersion(image.version))]));
    await transaction(['images'],'readwrite', tx => {
      const store=tx.objectStore('images');
      store.index('user').getAll(userId).onsuccess=event=>{
        if (!allowed()){tx.abort();return;}
        const keep=[];
        for(const row of event.target.result) {
          const orphan = ['book-covers','external-covers'].includes(row.bucket) ? !active.has(row.key) : row.bucket==='avatars' && avatarPath !== undefined && row.path !== avatarPath;
          if(orphan) {store.delete(row.key); if(urls.has(row.key)){URL.revokeObjectURL(urls.get(row.key));urls.delete(row.key);}}
          else keep.push(row);
        }
        let total=keep.reduce((sum,row)=>sum+row.size,0);
        keep.sort((a,b)=>a.touched-b.touched);
        while(total>150*1024*1024 || keep.length>MAX_IMAGE_ROWS) {const row=keep.shift();total-=row.size;store.delete(row.key);}
      };
    });
  }
  async function clearLibrary() {
    if (!allowed()) return false;
    epoch++;
    return transaction(['books','library','images'],'readwrite',tx=>{
      for(const name of ['books','library','images']) {
        const store=tx.objectStore(name);
        store.index('user').getAll(userId).onsuccess=event=>{if(!allowed()){tx.abort();return;}for(const row of event.target.result)store.delete(row.key);};
      }
    });
  }
  function dispose() {epoch++;for(const url of urls.values())URL.revokeObjectURL(url);urls.clear();pending.clear();}
  return {userId,readLibrary,saveLibrary,getDaily,saveDaily,resolveImage,pruneImages,clearLibrary,dispose,metrics};
}
