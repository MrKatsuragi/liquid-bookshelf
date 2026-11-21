// Runs a list of search attempts in order, but if the first one is still waiting on the book
// services after `headStartMs`, the rest start right away instead of queueing behind it.
// Answers are still used in order, and the caller can stop early; an extra attempt that turned
// out not to be needed is simply ignored (it still fills the cache). A quick first answer
// starts nothing extra, so the outside services only see more calls when they are slow anyway.
export function stagedAttempts(count, run, { headStartMs = 600, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const started = new Array(count);
  const start = (index) => {
    if (!started[index]) {
      const promise = Promise.resolve().then(() => run(index));
      promise.catch(() => {}); // an extra that fails unread must not crash the request
      started[index] = promise;
    }
    return started[index];
  };
  const timer = count > 1
    ? setTimer(() => { for (let index = 1; index < count; index += 1) start(index); }, headStartMs)
    : null;
  const stop = () => { if (timer !== null) clearTimer(timer); };
  start(0).then(stop, stop);
  // Everything started so far, finished either way (for work that continues after the answer).
  const settled = () => Promise.allSettled(started.filter(Boolean));
  return { get: start, stop, settled };
}

// Waits for `promise` until `deadlineAt` (a Date.now() time); null if the time ran out first.
// A rejection still comes through, so failures behave exactly as without a deadline.
export function beforeDeadline(promise, deadlineAt, { now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const remaining = deadlineAt - now();
  if (remaining <= 0) return Promise.resolve(null);
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimer(() => resolve(null), remaining); });
  return Promise.race([promise, timeout]).finally(() => clearTimer(timer));
}
