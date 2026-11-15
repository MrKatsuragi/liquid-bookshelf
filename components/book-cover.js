'use client';
// Book covers and profile pictures, with the private-cover cache they read from.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { BookOpen, UserCircle } from 'lucide-react';
import { coverVersion, bookImageIdentity } from '@/lib/cache/private-library';
import { buildDefaultAvatarSvg, defaultAvatarOptions } from '@/lib/ui/default-avatars';
import { clothColor } from '@/lib/ui/cloth-color';

export const PrivateCoverCacheContext = createContext(null);

export function SocialAvatar({person}) {
 const context=useContext(PrivateCoverCacheContext);
 const [image,setImage]=useState(null);
 useEffect(()=>{
  let cancelled=false;
  if(!person.avatarUrl||!context)return;
  context.cache.resolveImage('social-images',person.avatarUrl,person.avatarVersion,()=>Promise.resolve(person.avatarUrl)).then(url=>{if(!cancelled)setImage({key:person.avatarUrl+person.avatarVersion,url});});
  return()=>{cancelled=true;};
 },[context,person.avatarUrl,person.avatarVersion]);
 const src=image?.key===person.avatarUrl+person.avatarVersion?image.url:'';
 return <Avatar username={person.username} avatarId={person.avatarId} src={src} />;
}

export function Avatar({ email, username, src, avatarId, large = false }) {
  const [failedSrc,setFailedSrc]=useState('');
  const initial = username?.[0]?.toUpperCase() || email?.[0]?.toUpperCase() || 'B';
  const defaultAvatar = defaultAvatarOptions.find((avatar) => avatar.id === avatarId);
  if (src && src!==failedSrc) {
    return (
      <span className={large ? 'avatar large' : 'avatar'}>
        <img
          src={src}
          alt=""
          onError={() => {
            setFailedSrc(src);
            console.warn('[Bookshelf profile] Avatar image failed to load', { hasSignedUrl: src.includes('/storage/v1/object/sign/') });
          }}
        />
      </span>
    );
  }
  if (defaultAvatar) {
    return (
      <span
        className={large ? 'avatar large default-avatar' : 'avatar default-avatar'}
        dangerouslySetInnerHTML={{ __html: buildDefaultAvatarSvg(defaultAvatar, large) }}
      />
    );
  }
  return (
    <span className={large ? 'avatar large fallback' : 'avatar fallback'}>
      {large ? <UserCircle size={42} /> : initial}
    </span>
  );
}

// Cards, spines and menus get the cached small copy; `full` is for covers shown big
// (Book Detail, the editor, the feed's open book). See lib/ui/cover-thumbnail.js.
// Small covers also unload once they are far off screen and load again on the way back,
// so decoded-image memory follows what is near the viewport, not the library's size
// (iPhone Safari kills the page at about 2 GB; see the JetsamEvent of 2026-11-04).
const coverUnloadMargin = '1500px 0px';

// clothTitle: the title that picks the cloth colour, when it should lag behind the typed title (the editor).
export function Cover({ book, large = false, priority = false, full = false, clothTitle = book.title }) {
  const [failedUrl, setFailedUrl] = useState('');
  const context=useContext(PrivateCoverCacheContext);
  const element=useRef(null);
  const [localImage,setLocalImage]=useState(null);
  const [near,setNear]=useState(Boolean(priority || full));
  useEffect(()=>{
    if(full) return undefined;
    const node=element.current;
    if(!node || typeof IntersectionObserver==='undefined'){setNear(true);return undefined;}
    const observer=new IntersectionObserver(entries=>setNear(entries[entries.length-1].isIntersecting),{rootMargin:coverUnloadMargin});
    observer.observe(node);
    return()=>observer.disconnect();
  },[full]);
  const version=coverVersion(book);
  const image=bookImageIdentity(book);
  const imageBucket=image?.bucket,path=image?.path;
  const privateImage=Boolean(context && !book.preview_suggested && image && (book.cover_path || book.id));
  const imageKey=`${imageBucket}:${path}:${version}:${full ? 'full' : 'thumb'}`;
  const coverUrl = privateImage ? (localImage?.key===imageKey?localImage.url:'') : book.cover_display_url || book.cover_url || '';
  // Resolves when the cover comes near; coming back is instant (the cache keeps its URL).
  useEffect(()=>{
    if(!privateImage || !near) return undefined;
    let cancelled=false;
    context.cache.resolveImage(imageBucket,path,version,()=>imageBucket==='book-covers'?context.resolveCover(path):Promise.resolve(path),{thumbnail:!full})
      .then(url=>{if(!cancelled)setLocalImage({key:imageKey,url});});
    return()=>{cancelled=true;};
  },[privateImage,near,context,imageBucket,path,version,imageKey,full]);

  useEffect(() => {
    setFailedUrl('');
  }, [coverUrl]);

  // One element in both states, so the observer keeps watching the same node.
  const showImage = Boolean(coverUrl) && failedUrl !== coverUrl && (full || near);
  // A book with no cover at all (or a broken one) gets a cloth cover with its title, at full size;
  // a private cover that is still loading keeps the plain placeholder so nothing flashes.
  const titled = full && !showImage && Boolean(book.title) && (coverUrl ? failedUrl === coverUrl : !image);
  return (
    <span ref={element} className={`book-cover${large ? ' large' : ''}${titled ? ' titled' : showImage ? '' : ' placeholder'}`}
      {...(titled ? { style: { '--cloth': clothColor(clothTitle) }, role: 'img', 'aria-label': `${book.title} cover` } : {})}>
      {titled ? <span className="titled-cover-text"><strong>{book.title}</strong>{book.author && <small>{book.author}</small>}</span> : showImage ? <img
          src={coverUrl}
          alt={`${book.title || 'Book'} cover`}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'auto'}
          onError={() => setFailedUrl(coverUrl)}
        /> : <BookOpen size={large ? 34 : 22} />}
    </span>
  );
}
