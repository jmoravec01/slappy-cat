// Fixed-window rate limiter: key -> {n, reset}. Swept by janitor.js.
export const buckets = new Map();

// true when this request is over `max` hits in the current window
export function limited(key, max, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b && buckets.size >= 50_000) buckets.delete(buckets.keys().next().value); // full: evict the oldest bucket, don't fail closed
  if (!b || b.reset <= now) { b = { n: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.n++;
  return b.n > max;
}
