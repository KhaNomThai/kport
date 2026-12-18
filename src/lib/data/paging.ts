/** Rows asked for per request; the server may send fewer (its max_rows cap). */
const PAGE = 1000;

type Page<T> = PromiseLike<{
  data: T[] | null;
  error: { message: string } | null;
  count: number | null;
}>;

/**
 * Every row of a query. PostgREST silently cuts each response at max_rows
 * (1000 on Supabase), so a plain select would drop the rest of a long ledger.
 * `page` builds the query fresh each call with `{ count: "exact" }`, an order
 * that ends on a unique column (stable pages) and `.range(from, to)`. Paging
 * stops at `count`, not at a short page, so it is right whatever the cap is.
 */
export async function selectAll<T>(
  page: (from: number, to: number) => Page<T>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error, count } = await page(
      rows.length,
      rows.length + PAGE - 1,
    );
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return rows;
    rows.push(...data);
    if (count !== null && rows.length >= count) return rows;
  }
}
