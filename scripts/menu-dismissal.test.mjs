import test from 'node:test';
import assert from 'node:assert/strict';
import { createDismissInteractionGuard } from '../lib/ui/dismiss-interaction-guard.js';

test('outside pointerdown consumes the follow-up click instead of opening a book', () => {
  const guard = createDismissInteractionGuard();
  let menuOpen = true;

  guard.mark({ type: 'pointerdown', pointerId: 7 }, () => {
    menuOpen = false;
  });
  assert.equal(menuOpen, true);
  guard.consume({ type: 'click', pointerId: undefined })?.onDismiss();
  assert.equal(menuOpen, false);
  assert.equal(guard.isPending(), false);
});

test('a second tap starts a new interaction after dismissal', () => {
  const guard = createDismissInteractionGuard();

  guard.mark({ type: 'pointerdown', pointerId: 7 });
  guard.start({ type: 'pointerdown', pointerId: 8 });
  assert.equal(guard.consume({ type: 'click', pointerId: 8 }), false);
});

test('backdrop dismissal stays open through pointerup and closes on click', () => {
  const guard = createDismissInteractionGuard();
  let menuOpen = true;

  guard.mark({ type: 'pointerdown', pointerId: 2 }, () => {
    menuOpen = false;
  });
  assert.equal(menuOpen, true);
  assert.equal(guard.isPending(), true);
  guard.consume({ type: 'click', pointerId: 2 })?.onDismiss();
  assert.equal(menuOpen, false);
});

test('a Safari-like click retargeted to a book is still consumed', () => {
  const guard = createDismissInteractionGuard();
  let cardActivations = 0;
  let menuOpen = true;

  guard.mark({ type: 'pointerdown', pointerId: 3 }, () => {
    menuOpen = false;
  });
  guard.consume({ type: 'click', pointerId: undefined })?.onDismiss();
  assert.equal(menuOpen, false);
  assert.equal(cardActivations, 0);
});

test('a matching pointer click is consumed exactly once', () => {
  const guard = createDismissInteractionGuard();

  guard.mark({ type: 'pointerdown', pointerId: 12 });
  assert.ok(guard.consume({ type: 'click', pointerId: 12 }));
  assert.equal(guard.consume({ type: 'click', pointerId: 12 }), false);
});

test('a new pointerdown clears the previous dismissed gesture', () => {
  const guard = createDismissInteractionGuard();

  guard.mark({ type: 'pointerdown', pointerId: 4 });
  guard.start({ type: 'pointerdown', pointerId: 5 });
  assert.equal(guard.consume({ type: 'click', pointerId: 5 }), false);
  assert.equal(guard.isPending(), false);
});

test('keyboard or non-pointer dismissal consumes the next click', () => {
  const guard = createDismissInteractionGuard();

  guard.mark({ type: 'click' });
  assert.ok(guard.consume({ type: 'click' }));
});

test('edit backdrop owns the complete dismissal tap', () => {
  const guard = createDismissInteractionGuard();
  let editMounted = true;
  let bookBActivations = 0;

  guard.mark({ type: 'pointerdown', pointerId: 21 }, () => {
    editMounted = false;
  });
  assert.equal(editMounted, true);
  assert.equal(guard.isPending(), true);

  // The modal remains mounted through pointerup, so the underlying card cannot activate.
  assert.equal(editMounted, true);
  assert.equal(bookBActivations, 0);

  guard.consume({ type: 'click', pointerId: 21 })?.onDismiss();
  assert.equal(editMounted, false);
  assert.equal(bookBActivations, 0);

  // A separate second tap is allowed to open Book B normally.
  bookBActivations += 1;
  assert.equal(bookBActivations, 1);
});

test('a retargeted click cannot activate Book B after edit dismissal', () => {
  const guard = createDismissInteractionGuard();
  let editMounted = true;
  let bookBActivations = 0;

  guard.mark({ type: 'pointerdown', pointerId: 22 }, () => {
    editMounted = false;
  });
  const dismissed = guard.consume({ type: 'click', pointerId: undefined });
  dismissed?.onDismiss();

  assert.equal(editMounted, false);
  assert.equal(bookBActivations, 0);
  assert.equal(guard.isPending(), false);
});

test('dismissal ownership survives render/unmount and blocks the full rapid touch sequence', () => {
  let clock = 0, actions = 0;
  const guard = createDismissInteractionGuard({ now: () => clock });
  const input = type => ({ type, pointerId: 7, pointerType: 'touch', clientX: 350, clientY: 90, detail: 1 });
  assert.equal(guard.request(input('click'), () => actions++), true);
  // The local modal may disappear, but its app-owned interaction remains active.
  clock = 20;
  for (const type of ['pointerdown', 'pointerup', 'click']) {
    assert.equal(guard.blockRepeatedEvent(input(type)), true);
  }
  assert.equal(guard.request(input('click'), () => actions++), false);
  assert.equal(actions, 1);
  clock = 371;
  assert.equal(guard.blockRepeatedEvent(input('pointerdown')), false);
  guard.start(input('pointerdown'));
  assert.equal(guard.request(input('click'), () => actions++), true);
  assert.equal(actions, 2);
});

test('an input burst retains ownership until the last repeated touch settles', () => {
  let clock = 0;
  const guard = createDismissInteractionGuard({ now: () => clock });
  const touch = type => ({ type, pointerId: 4, clientX: 80, clientY: 80 });
  guard.request(touch('click'), () => {});
  for (const time of [200, 400, 600, 800]) {
    clock = time;
    assert.equal(guard.blockRepeatedEvent(touch('pointerdown')), true);
    assert.equal(guard.blockRepeatedEvent(touch('pointerup')), true);
    assert.equal(guard.blockRepeatedEvent(touch('click')), true);
  }
  clock = 1100;
  assert.equal(guard.isDismissing(), true);
  clock = 1151;
  assert.equal(guard.isDismissing(), false);
});

test('a fresh interaction elsewhere is not blocked after closing an overlay', () => {
  const guard = createDismissInteractionGuard({ now: () => 0 });
  guard.request({ type: 'click', detail: 1, clientX: 350, clientY: 90 }, () => {});
  const elsewhere = { type: 'pointerdown', pointerId: 8, clientX: 30, clientY: 700 };
  assert.equal(guard.blockRepeatedEvent(elsewhere), false);
  guard.start(elsewhere);
  assert.equal(guard.isDismissing(), false);
  let opened = false;
  assert.equal(guard.request({ ...elsewhere, type: 'click' }, () => { opened = true; }), true);
  assert.equal(opened, true);
});

test('a held blocked pointer cannot leak pointerup or a delayed click to the new layer', () => {
  let clock = 0;
  const guard = createDismissInteractionGuard({ now: () => clock });
  const input = type => ({ type, pointerId: 9, clientX: 350, clientY: 90 });
  guard.request(input('click'), () => {});
  clock = 20;
  assert.equal(guard.blockRepeatedEvent(input('pointerdown')), true);
  clock = 1000;
  assert.equal(guard.blockRepeatedEvent(input('pointerup')), true);
  assert.equal(guard.blockRepeatedEvent(input('click')), true);
});

test('cancelled repeated pointers release ownership safely for a later gesture', () => {
  let clock = 0;
  const guard = createDismissInteractionGuard({ now: () => clock });
  const input = type => ({ type, pointerId: 5, clientX: 350, clientY: 90 });
  guard.request(input('click'), () => {});
  guard.blockRepeatedEvent(input('pointerdown'));
  guard.clear();
  clock = 1000;
  assert.equal(guard.blockRepeatedEvent(input('pointerup')), false);
  assert.equal(guard.blockRepeatedEvent(input('click')), false);
});

test('repeated Escape cannot close an underlying layer during dismissal', () => {
  let clock = 0, actions = 0;
  const guard = createDismissInteractionGuard({ now: () => clock });
  const escape = { type: 'keydown', key: 'Escape' };
  guard.request(escape, () => actions++);
  clock = 30;
  assert.equal(guard.blockRepeatedEvent(escape), true);
  assert.equal(guard.blockRepeatedEvent({ type: 'keydown', key: 'Tab' }), false);
  assert.equal(guard.request(escape, () => actions++), false);
  clock = 381;
  assert.equal(guard.blockRepeatedEvent(escape), false);
  assert.equal(guard.request(escape, () => actions++), true);
  assert.equal(actions, 2);
});

test('a delayed Safari click without pointerId still belongs to its blocked pointer', () => {
  let clock = 0;
  const guard = createDismissInteractionGuard({ now: () => clock });
  const input = type => ({ type, pointerId: 9, clientX: 350, clientY: 90 });
  guard.request(input('click'), () => {});
  clock = 20;
  assert.equal(guard.blockRepeatedEvent(input('pointerdown')), true);
  clock = 1000;
  assert.equal(guard.blockRepeatedEvent(input('pointerup')), true);
  clock = 1500;
  assert.equal(guard.blockRepeatedEvent({ type: 'click', detail: 1, clientX: 350, clientY: 90 }), true);
});

test('right-clicking another book while a quick menu is open switches the menu, not the browser menu', async () => {
  const { readFile } = await import('node:fs/promises');
  const app = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('onContextMenu={switchBookMenuFromBackdrop}'));
  const handler = app.slice(app.indexOf('function switchBookMenuFromBackdrop'), app.indexOf('function cancelDismissInteraction'));
  assert.ok(handler.includes('event.preventDefault()'));
  assert.ok(handler.includes(".library-view .book-card[data-book-id]"));
  assert.ok(handler.includes('setOpenMenuId(card?.dataset.bookId || null)'));
});

test('right-clicking the read chip on a card opens the book menu (the chip does not swallow it)', async () => {
  const { readFile } = await import('node:fs/promises');
  const app = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  const chip = app.slice(app.indexOf('className={`badge badge-toggle'), app.indexOf('{readLabel}</button>'));
  assert.ok(!chip.includes('onContextMenu'));
});
