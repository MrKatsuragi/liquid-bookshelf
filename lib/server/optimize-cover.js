import sharp from 'sharp';

// Match the existing uploaded-cover bounds. Applies only to newly imported
// images; existing objects and their cached identities are never rewritten.
export async function optimizeImportedCover(imported) {
  const body = await sharp(imported.body, { limitInputPixels: 40_000_000, animated: false })
    .rotate().resize({ width: 900, height: 1400, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88, effort: 4 }).toBuffer();
  const original = await sharp(imported.body, { limitInputPixels: 40_000_000 }).metadata();
  if (body.length >= imported.body.length && original.width <= 900 && original.height <= 1400) return imported;
  return { ...imported, body, contentType: 'image/webp', extension: 'webp' };
}
