// Share one viewport observer across repeated titles; release it after the last card.
export function createViewportObserver(Observer) {
  const callbacks = new Map();
  let observer;
  return function observe(element, callback) {
    const Constructor = Observer || globalThis.IntersectionObserver;
    if (!Constructor) { callback(true); return () => {}; }
    if (!observer) observer = new Constructor(entries => {
      for (const entry of entries) callbacks.get(entry.target)?.(entry.isIntersecting);
    }, { rootMargin: '0px' });
    callbacks.set(element, callback);
    observer.observe(element);
    return () => {
      if (callbacks.get(element) !== callback) return;
      callbacks.delete(element);
      observer.unobserve(element);
      if (!callbacks.size) { observer.disconnect(); observer = undefined; }
    };
  };
}
export const observeTitleVisibility = createViewportObserver();