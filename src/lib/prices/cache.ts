/** Quotes and FX younger than this are reused instead of calling the APIs again. */
export const MAX_AGE_MS = 15 * 60_000;

export function isFresh(
  fetchedAt: string | undefined,
  now: number,
  maxAgeMs = MAX_AGE_MS,
): boolean {
  if (!fetchedAt) return false;
  const age = now - Date.parse(fetchedAt); // timestamptz ISO string, not a trade date
  return age >= 0 && age < maxAgeMs;
}

/**
 * Unique symbols with no cached quote or one older than MAX_AGE_MS, never
 * fetched first, then oldest first. A run refreshes only the first few, so
 * this order makes later runs reach the rest instead of redoing the same ones.
 */
export function staleSymbols(
  symbols: readonly string[],
  cached: readonly { symbol: string; fetched_at: string }[],
  now: number,
): string[] {
  const fetchedAt = new Map(cached.map((c) => [c.symbol, c.fetched_at]));
  const age = (s: string) => {
    const at = fetchedAt.get(s);
    return at ? Date.parse(at) : -Infinity;
  };
  return [...new Set(symbols)]
    .filter((s) => !isFresh(fetchedAt.get(s), now))
    .sort((a, b) => age(a) - age(b));
}
