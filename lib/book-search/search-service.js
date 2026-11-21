import { mergeCandidates } from './candidates.js';
import { activeProviders } from './provider-registry.js';

export async function discoverBooks(context) {
  const providers = activeProviders(context);
  const initialGroups = await settleProviderCalls(
    providers.map((provider) => ({
      provider,
      execute: () => executeProviderLookup(provider, context),
    })),
  );
  logProviderFailures(initialGroups);

  const initialRecords = initialGroups.flatMap((group) => group.records || []);
  let groups = initialGroups;
  let records = initialRecords;

  if (context.mode === 'deep' && !context.isbn) {
    const discoveredIsbns = [...new Set(
      mergeCandidates(initialRecords, context).map((candidate) => candidate.isbn).filter(Boolean),
    )].slice(0, 3);
    if (discoveredIsbns.length > 0) {
      const enrichmentGroups = await settleProviderCalls(
        discoveredIsbns.flatMap((isbn) => providers
          .filter((provider) => typeof provider.lookupISBN === 'function')
          .map((provider) => ({
            provider,
            execute: () => provider.lookupISBN(isbn, { ...context, isbn }),
          }))),
      );
      logProviderFailures(enrichmentGroups);
      groups = [...groups, ...enrichmentGroups];
      records = [...records, ...enrichmentGroups.flatMap((group) => group.records || [])];
    }
  }

  return {
    candidates: mergeCandidates(records, context),
    groups,
    rawRecordCount: records.length,
  };
}

export function canCacheDiscovery(discovery = {}) {
  return Array.isArray(discovery.candidates)
    && discovery.candidates.length > 0
    && Array.isArray(discovery.groups)
    && discovery.groups.length > 0
    && discovery.groups.every((group) => !group?.error || group?.disabled);
}

// How long the shared cache keeps a search: a full answer from every service 24 hours (an ISBN
// 30 days); books from some services while another failed only 1 hour, so a missing service's
// books come back soon (user choice 2026-11-21). Nothing found means nothing is kept.
export function discoveryCacheHours(discovery = {}, { isbn = false } = {}) {
  if (canCacheDiscovery(discovery)) return isbn ? 24 * 30 : 24;
  const partial = Array.isArray(discovery.candidates) && discovery.candidates.length > 0
    && Array.isArray(discovery.groups) && discovery.groups.some((group) => group && !group.error && (group.records || []).length > 0);
  return partial ? 1 : 0;
}

export function executeProviderLookup(provider, context) {
  if (context.isbn) return provider.lookupISBN(context.isbn, context);
  if (context.identifier) return provider.lookupIdentifier(context.identifier, context);
  return provider.search(context);
}

function logProviderFailures(groups = []) {
  groups.filter((group) => group.error).forEach((group) => {
    console.warn('[Book search] Provider response unavailable', {
      provider: group.provider,
      status: group.status || 0,
      error: group.error,
    });
  });
}

export async function settleProviderCalls(calls = []) {
  const settled = await Promise.allSettled(calls.map(({ execute }) => execute()));
  return settled.map((result, index) => {
    const provider = calls[index]?.provider;
    if (result.status === 'fulfilled') return result.value;
    console.warn('[Book search] Provider unavailable', {
      provider: provider?.id || provider?.label || 'unknown',
      error: result.reason?.name || 'ProviderError',
    });
    return {
      provider: provider?.label || provider?.id || 'Unknown provider',
      records: [],
      elapsedMs: 0,
      status: 0,
      totalAvailable: null,
      error: 'provider unavailable',
    };
  });
}
