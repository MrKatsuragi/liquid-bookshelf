const PLACEHOLDER_PATTERN = /(?:liquid-bookshelf-(?:logo|icon)|favicon|no[-_ ]?cover|placeholder)/i;

export function normalizeExternalCoverUrl(value = '') {
  const raw = String(value || '').trim();
  if (!raw || /^data:|^blob:/i.test(raw)) return '';
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    if (PLACEHOLDER_PATTERN.test(url.pathname) || PLACEHOLDER_PATTERN.test(url.hostname)) return '';
    return url.toString();
  } catch {
    return '';
  }
}

export function selectedExternalCover(record = {}) {
  const nestedCandidates = [
    record.selectedCover?.url,
    record.editionIdentity?.editionCover,
    record.editionCover,
    record.displayCover,
    record.cover_url,
    record.coverUrl,
    record.coverUrls?.large,
    record.coverUrls?.medium,
    record.coverUrls?.small,
  ];
  const arrayCandidates = Array.isArray(record.coverCandidates)
    ? record.coverCandidates.flatMap((candidate) => selectedExternalCover(candidate))
    : [];
  return [...nestedCandidates, ...arrayCandidates].map(normalizeExternalCoverUrl).find(Boolean) || '';
}

export function normalizeSelectedCover(record = {}) {
  if (record.removeCover) return { type: 'none' };
  if (record.cover_path) return { type: 'storage', path: String(record.cover_path) };
  const url = selectedExternalCover(record);
  return url ? { type: 'external', url } : { type: 'none' };
}

export function coverPayload(record = {}, uploadedPath = '') {
  if (uploadedPath) return { cover_url: null, cover_path: uploadedPath };
  const selected = normalizeSelectedCover(record);
  if (selected.type === 'external') return { cover_url: selected.url, cover_path: null };
  if (selected.type === 'storage') return { cover_url: null, cover_path: selected.path };
  return { cover_url: null, cover_path: null };
}

export function classifyCoverSave({ selectedCover, savedPayload } = {}) {
  const selected = selectedCover?.type || 'none';
  const saved = savedPayload?.cover_path
    ? 'storage'
    : savedPayload?.cover_url
      ? 'external'
      : 'none';
  if (selected !== 'none' && saved === 'none') return 'COVER_LOST_BEFORE_SAVE';
  if (selected === 'none' && saved === 'none') return 'NO_PROVIDER_COVER';
  return 'PERSISTED_COVER';
}
