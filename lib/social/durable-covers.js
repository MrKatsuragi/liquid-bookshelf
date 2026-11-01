import {createHash} from 'node:crypto';
import {validSocialStoragePath} from './image.js';

const BUCKET='book-covers';
const RASTER=new Set(['image/jpeg','image/png','image/webp']);
const EXTENSIONS={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const MAX_BYTES=5*1024*1024;

// Copy each newly accepted recommendation's cover into the recipient's own
// storage, so it survives the sender editing or deleting the source book.
// The service client only resolves the descriptor (social_asset authorizes the
// reader); every write goes through the recipient's own RLS-bound client.
export async function preserveAcceptedCovers({client,admin,userId,books,optimizeCover,externalCover}){
 const pending=(books||[]).filter(book=>book?.id&&book.user_id===userId&&!book.cover_path&&!book.cover_url).slice(0,20);
 const preserved=new Map();
 if(!pending.length||!admin)return preserved;
 let next=0;
 const worker=async()=>{
  while(next<pending.length){
   const book=pending[next++];
   try{const cover=await preserveOne({client,admin,userId,book,optimizeCover,externalCover});if(cover)preserved.set(book.id,cover);}
   catch{/* A missing cover never fails a committed acceptance. */}
  }
 };
 await Promise.all(Array.from({length:Math.min(3,pending.length)},worker));
 return preserved;
}

async function preserveOne({client,admin,userId,book,optimizeCover,externalCover}){
 const asset=await admin.rpc('social_asset',{reader_id:userId,kind:'accepted',target_id:book.id,book_id:null,item_position:null});
 if(asset.error||!asset.data)return null;
 const descriptor=asset.data;
 let image=null;
 if(descriptor.path){
  if(descriptor.bucket!==BUCKET||!validSocialStoragePath(descriptor))return null;
  const download=await admin.storage.from(BUCKET).download(descriptor.path);
  if(download.error||!download.data)return null;
  image={body:Buffer.from(await download.data.arrayBuffer()),contentType:download.data.type};
 }else if(descriptor.externalUrl){
  try{image=await externalCover(descriptor.externalUrl);}
  catch{
   // The provider is unreachable right now: keep its URL rather than no cover.
   return updateCover(client,userId,book.id,{cover_url:descriptor.externalUrl});
  }
 }else return null;
 if(!image?.body?.length||image.body.length>MAX_BYTES||!RASTER.has(image.contentType))return null;
 const optimized=optimizeCover?await optimizeCover({...image,extension:EXTENSIONS[image.contentType]}):image;
 const extension=optimized.extension||EXTENSIONS[optimized.contentType];
 if(!extension||!RASTER.has(optimized.contentType))return null;
 const digest=createHash('sha256').update(String(descriptor.revision||book.id)).digest('hex').slice(0,20);
 const path=`${userId}/books/${book.id}/cover-${digest}.${extension}`;
 const upload=await client.storage.from(BUCKET).upload(path,optimized.body,{contentType:optimized.contentType,cacheControl:'31536000',upsert:true});
 if(upload.error)return null;
 const fields={cover_path:path,...(descriptor.externalUrl?{cover_url:descriptor.externalUrl}:{})};
 const updated=await updateCover(client,userId,book.id,fields);
 if(!updated)await client.storage.from(BUCKET).remove([path]);
 return updated;
}

async function updateCover(client,userId,bookId,fields){
 const result=await client.from('books').update(fields).eq('id',bookId).eq('user_id',userId).select('id,cover_path,cover_url,updated_at').single();
 return result.error||!result.data?null:result.data;
}
