import { describe, expect, it } from "vitest";

// Proves the Vitest setup runs; real tests arrive with the calc engine in Step 4.
describe("test setup", () => {
  it("runs", () => {
    expect(1 + 1).toBe(2);
  });
});
