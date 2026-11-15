'use client';

import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { createLiveSocial, emptyLiveSocial } from '@/lib/social/live';
const empty = emptyLiveSocial();

export function useLiveSocial({
  enabled,
  userId,
  onBooksAdded
}) {
  const added = useRef(onBooksAdded);
  added.current = onBooksAdded;
  const controller = useMemo(() => createLiveSocial({
    onBooksAdded: (books, ownerId) => added.current?.(books, ownerId)
  }), []);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, () => empty);
  useEffect(() => {
    controller.setAccount(userId, enabled);
    return () => controller.setAccount('', false);
  }, [controller, userId, enabled]);
  useEffect(() => {
    if (!state.notice || state.panel) return;
    const timer = setTimeout(() => controller.act({
      type: 'clear-notice'
    }), 4500);
    return () => clearTimeout(timer);
  }, [controller, state.notice, state.panel]);
  const active = Boolean(enabled && userId && state.ownerId === userId);
  return {
    ...controller,
    active,
    live: true,
    state: active ? state : empty,
    suggested: empty.suggested,
    count: active ? state.inboxTotal + state.requests.length : 0
  };
}
