import { describe, expect, it } from "vitest";
import { selectAll } from "./paging";

/** A fake PostgREST: `rows` in the table, at most `cap` per response. */
function fakeTable(rows: number[], cap: number, withCount = true) {
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    return {
      data: rows.slice(from, Math.min(to + 1, from + cap)),
      error: null,
      count: withCount ? rows.length : null,
    };
  };
  return { page, calls };
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("selectAll", () => {
  it("returns one short page in a single request", async () => {
    const { page, calls } = fakeTable(range(33), 1000);
    expect(await selectAll(page)).toEqual(range(33));
    expect(calls).toEqual([[0, 999]]);
  });

  it("pages past the server cap until it has every row", async () => {
    const { page, calls } = fakeTable(range(2500), 1000);
    expect(await selectAll(page)).toEqual(range(2500));
    expect(calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("is still complete when the cap is lower than the page size", async () => {
    const { page } = fakeTable(range(7), 3);
    expect(await selectAll(page)).toEqual(range(7));
  });

  it("without a count, reads until an empty page", async () => {
    const { page, calls } = fakeTable(range(5), 3, false);
    expect(await selectAll(page)).toEqual(range(5));
    expect(calls).toHaveLength(3);
  });

  it("throws the query error", async () => {
    const page = async () => ({
      data: null,
      error: { message: "boom" },
      count: null,
    });
    await expect(selectAll(page)).rejects.toThrow("boom");
  });
});
