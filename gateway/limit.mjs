// A fixed-window counter in this instance's memory. Vercel's fluid compute
// keeps an instance warm across many requests, so this stops a burst; it is
// not a global limit across instances. For that, move the counters to a
// store (Upstash, Firestore) — the call sites stay the same.
const windows = new Map();

export function take(key, max, windowMs, now = Date.now()) {
  const w = windows.get(key);
  if (!w || now - w.start >= windowMs) {
    windows.set(key, { start: now, n: 1 });
    if (windows.size > 5000) for (const [k, v] of windows) if (now - v.start >= windowMs) windows.delete(k);
    return true;
  }
  if (w.n >= max) return false;
  w.n += 1;
  return true;
}

export function reset() { windows.clear(); }
