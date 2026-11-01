// Fetch only changed records. Bound concurrent requests and stop scheduling when
// the user signs out, changes accounts, or a newer load supersedes this one.
export async function fetchLibraryDelta(ids, fetchBatch, isCurrent, { batchSize = 100, concurrency = 3 } = {}) {
  if (!Number.isInteger(batchSize) || batchSize < 1 || !Number.isInteger(concurrency) || concurrency < 1) throw new RangeError('Invalid batch limits');
  const uniqueIds = [...new Set(ids)], rows = [];
  for (let offset = 0; offset < uniqueIds.length; offset += batchSize * concurrency) {
    if (!isCurrent()) return [];
    const batches = [];
    for (let index = offset; index < Math.min(uniqueIds.length, offset + batchSize * concurrency); index += batchSize) batches.push(uniqueIds.slice(index, index + batchSize));
    const pages = await Promise.all(batches.map(fetchBatch));
    if (!isCurrent()) return [];
    rows.push(...pages.flat());
  }
  return rows;
}
