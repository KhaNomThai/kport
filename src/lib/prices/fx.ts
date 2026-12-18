/**
 * USD→THB from Frankfurter (free, no key). v2 is the current API:
 * GET https://api.frankfurter.dev/v2/rates?base=USD&quotes=THB
 * → [{ "date": "2026-12-18", "base": "USD", "quote": "THB", "rate": 34.058 }]
 */
export async function getUsdThb(
  fetchFn: typeof fetch = fetch,
): Promise<number> {
  const res = await fetchFn(
    "https://api.frankfurter.dev/v2/rates?base=USD&quotes=THB",
    { signal: AbortSignal.timeout(8_000), cache: "no-store" },
  );
  if (!res.ok) throw new Error(`Frankfurter HTTP ${res.status}`);
  const body = (await res.json()) as unknown;
  const row = Array.isArray(body)
    ? (body as { quote?: unknown; rate?: unknown }[]).find(
        (r) => r.quote === "THB",
      )
    : undefined;
  const rate = Number(row?.rate);
  if (!(rate > 0)) throw new Error("Frankfurter returned no USD/THB rate");
  return rate;
}
