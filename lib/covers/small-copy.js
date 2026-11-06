import sharp from 'sharp';

// The small WebP that replaces an oversized stored cover (see lib/server/cover-maintenance.js):
// same bounds and quality as optimizeImportedCover, saved beside the original as "<name>-small.webp".
const SMALL_SUFFIX = '-small.webp';
export const smallPathFor = (path) => `${path.replace(/\.[a-z0-9]+$/i, '')}${SMALL_SUFFIX}`;
export const isSmallCopy = (path) => path.endsWith(SMALL_SUFFIX);

export async function shrinkCover(buffer) {
  return sharp(buffer, { limitInputPixels: 40_000_000, animated: false })
    .rotate().resize({ width: 900, height: 1400, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88, effort: 4 }).toBuffer();
}
