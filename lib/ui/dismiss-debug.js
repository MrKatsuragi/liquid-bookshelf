// Opt-in Preview diagnostics. No network, account data, or production activation.
import { previewDemoAllowed } from '../community/model.js';
let sink = null;

export function recordDismissDebug(type, detail = {}) {
  sink?.(type, detail);
}

export function dismissDebugAllowed(enabled, hostname, search) {
  return Boolean(enabled && new URLSearchParams(search).get('dismissDebug') === '1' && previewDemoAllowed({
    vercelEnv: 'preview',
    hostname
  }));
}

function nodeLabel(node) {
  if (!node?.tagName) return node === window ? 'window' : node === document ? 'document' : 'none';
  return node.tagName.toLowerCase() + (typeof node.className === 'string' ? '.' + node.className.trim().split(/\s+/).slice(0, 4).join('.') : '');
}

function safeError(error) {
  return String(error?.stack || error?.message || error || '').slice(0, 6000).replace(/https?:\/\/[^\s)]+/g, value => {
    try {
      const url = new URL(value);
      return url.origin + url.pathname;
    } catch {
      return '[url]';
    }
  }).replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[email]').replace(/Bearer\s+\S+|eyJ[\w.-]{20,}/g, '[credential]').replace(/[a-f0-9]{8}-[a-f0-9-]{27,}/gi, '[id]');
}

export function startDismissDebug(enabled) {
  if (!dismissDebugAllowed(enabled, location.hostname, location.search)) return () => {};
  const key = 'liquid-bookshelf:dismiss-debug-v1';
  const durableKey = 'liquid-bookshelf:dismiss-debug-v2';
  let previousRuns = [];
  try {
    const saved = JSON.parse(localStorage.getItem(durableKey) || 'null');
    if (saved?.version === 2 && Array.isArray(saved.runs)) previousRuns = saved.runs.filter(run => Array.isArray(run?.events)).slice(0, 3);
  } catch {/* Safari may deny storage; show its status below. */}
  if (!previousRuns.length) {
    try {
      const legacy = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (Array.isArray(legacy?.events)) previousRuns = [legacy];
    } catch {/* Session fallback is best effort. */}
  }
  const previous = previousRuns[0] || null;
  const events = [];
  let interaction = 0;
  let appState = {};
  let sequence = 0;
  const run = {
    version: 2,
    runId: crypto.randomUUID(),
    started: new Date().toISOString(),
    userAgent: navigator.userAgent,
    viewport: [innerWidth, innerHeight],
    events
  };
  const box = document.createElement('details');
  box.dataset.dismissDebug = 'true';
  Object.assign(box.style, {
    position: 'fixed',
    bottom: '8px',
    left: '8px',
    zIndex: '2147483647',
    maxWidth: 'calc(100vw - 16px)',
    maxHeight: '40vh',
    overflow: 'auto',
    background: '#142d36',
    color: '#fff',
    padding: '8px',
    borderRadius: '10px',
    font: '12px system-ui'
  });
  const summary = document.createElement('summary');
  summary.textContent = 'Dismiss diagnostics · recording';
  const requestedProbe = new URLSearchParams(location.search).get('renderProbe');
  const probeStyle = document.createElement('style');
  const probes = {
    'no-card-blur': {
      selector: '.library-view .book-card',
      label: 'Grid blur OFF'
    },
    'no-overlay-blur': {
      selector: '.modal-backdrop,.modal-backdrop *',
      label: 'Modal blur OFF'
    }
  };
  const probe = Object.hasOwn(probes, requestedProbe) ? probes[requestedProbe] : null;
  if (probe) {
    // Isolate compositor effects without changing dismissal or scroll locking.
    probeStyle.textContent = probe.selector + '{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}';
    document.head.append(probeStyle);
    summary.textContent = 'Diagnostics · ' + probe.label;
  }
  run.renderProbe = probe ? requestedProbe : 'normal';
  run.devicePixelRatio = devicePixelRatio;
  const save = document.createElement('button');
  save.type = 'button';
  save.textContent = 'Save diagnostic report';
  const storageStatus = document.createElement('p');
  const view = document.createElement('pre');
  Object.assign(view.style, {
    whiteSpace: 'pre-wrap',
    maxWidth: '330px'
  });
  box.append(summary, storageStatus, save, view);
  document.body.append(box);
  const domState = () => ({
    ...appState,
    socialMounted: !!document.querySelector('.social-panel'),
    bookMounted: !!document.querySelector('.book-modal'),
    backdrops: document.querySelectorAll('.modal-backdrop').length,
    bodyPosition: document.body.style.position,
    focus: nodeLabel(document.activeElement),
    scroll: [scrollX, scrollY]
  });
  const persist = () => {
    let durable = false;
    try {
      // Keep prior runs separate: startup and subsequent events must not erase
      // the recording that preceded a browser-process crash.
      localStorage.setItem(durableKey, JSON.stringify({
        version: 2,
        runs: [run, ...previousRuns]
      }));
      durable = true;
    } catch {/* Logging must not affect overlay behavior. */}
    try {
      sessionStorage.setItem(key, JSON.stringify(run));
    } catch {/* Optional compatibility fallback. */}
    storageStatus.textContent = 'Previous recordings: ' + previousRuns.length + ' · ' + (durable ? 'Browser storage: saved' : 'Browser storage unavailable — save before closing');
  };
  const record = (type, detail = {}) => {
    if (type === 'app-state') appState = detail;
    events.push({
      seq: ++sequence,
      time: Math.round(performance.now() * 10) / 10,
      interaction,
      type,
      detail,
      state: domState()
    });
    if (events.length > 120) events.shift();
    persist();
    if (box.open) view.textContent = JSON.stringify(events.slice(-8), null, 2);
  };
  sink = record;
  const onSave = () => {
    const blob = new Blob([JSON.stringify({
      previous,
      previousRuns,
      current: run
    }, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'bookshelf-dismiss-diagnostics.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  save.addEventListener('click', onSave);
  const types = ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'click', 'keydown', 'focusin', 'focusout', 'transitionend', 'animationend'];
  const capture = event => {
    if (event.target?.closest?.('[data-dismiss-debug]')) return;
    if (event.type === 'keydown' && !['Escape', 'Tab', 'Enter'].includes(event.key)) return;
    if (event.type === 'pointerdown') interaction++;
    record(event.type, {
      pointerType: event.pointerType || '',
      pointerId: event.pointerId ?? null,
      target: nodeLabel(event.target),
      currentTarget: 'document',
      defaultPrevented: event.defaultPrevented,
      propagationStopped: event.cancelBubble,
      phase: 'capture'
    });
    if (event.type === 'click') queueMicrotask(() => record('click-completed', {
      defaultPrevented: event.defaultPrevented,
      propagationStopped: event.cancelBubble
    }));
  };
  types.forEach(type => document.addEventListener(type, capture, true));
  const onError = event => record('exception', {
    error: safeError(event.error || event.message),
    line: event.lineno,
    column: event.colno
  });
  const onRejection = event => record('unhandled-rejection', {
    error: safeError(event.reason)
  });
  const onPageHide = event => record('pagehide', {
    persisted: event.persisted
  });
  const originalConsoleError = console.error;
  const diagnosticConsoleError = (...args) => {
    record('console-error', {
      messages: args.map(value => value instanceof Error || typeof value === 'string' ? safeError(value) : '[non-text argument]')
    });
    originalConsoleError.apply(console, args);
  };
  console.error = diagnosticConsoleError;
  addEventListener('error', onError);
  addEventListener('unhandledrejection', onRejection);
  addEventListener('pagehide', onPageHide);
  const observer = new MutationObserver(records => {
    for (const mutation of records) for (const [phase, nodes] of [['mount', mutation.addedNodes], ['unmount', mutation.removedNodes]]) for (const node of nodes) {
      if (node.nodeType === 1 && (node.matches?.('.modal-backdrop,.social-panel,.book-modal,.account-menu,.tabs,.menu-popover') || node.querySelector?.('.social-panel,.book-modal'))) record('dom-' + phase, {
        node: nodeLabel(node)
      });
    }
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
  record('diagnostics-start');
  // Sample only during scrolling, at most once per two seconds. Pixel count is
  // image resolution evidence, not a measurement of Safari's decoded/GPU memory.
  let lastScrollSample = -Infinity;
  const onScroll = () => {
    const now = performance.now();
    if (now - lastScrollSample < 2000) return;
    lastScrollSample = now;
    const cards = document.querySelectorAll('.library-view .book-card');
    const images = [...document.querySelectorAll('.library-view img')];
    record('scroll-render-sample', {
      cards: cards.length,
      attachedCoverImages: images.length,
      loadedCoverImages: images.filter(image => image.complete && image.naturalWidth).length,
      naturalImagePixels: images.reduce((sum, image) => sum + image.naturalWidth * image.naturalHeight, 0),
      gridCardBlur: cards[0] ? getComputedStyle(cards[0]).backdropFilter : null,
      documentHeight: document.documentElement.scrollHeight,
      renderProbe: run.renderProbe
    });
  };
  addEventListener('scroll', onScroll, {
    passive: true,
    capture: true
  });
  return () => {
    record('diagnostics-cleanup');
    sink = null;
    if (console.error === diagnosticConsoleError) console.error = originalConsoleError;
    observer.disconnect();
    types.forEach(type => document.removeEventListener(type, capture, true));
    removeEventListener('error', onError);
    removeEventListener('unhandledrejection', onRejection);
    removeEventListener('pagehide', onPageHide);
    save.removeEventListener('click', onSave);
    removeEventListener('scroll', onScroll, true);
    probeStyle.remove();
    box.remove();
  };
}
