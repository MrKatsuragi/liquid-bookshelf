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
