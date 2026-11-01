// Temporary previews own their URLs; cached images are released only by their cache.
const owned = new Set();
export function createLocalObjectUrl(blob) {
  const url = URL.createObjectURL(blob);
  owned.add(url);
  return url;
}
export function revokeLocalObjectUrl(url) {
  if (!owned.delete(url)) return;
  URL.revokeObjectURL(url);
}
