import { describe, expect, it } from "vitest";
import { LedgerChangedError, retryOnLedgerChange } from "./conflict";

/** A round that conflicts `conflicts` times, then returns how many rounds ran. */
function flaky(conflicts: number) {
  let rounds = 0;
  const round = async () => {
    rounds++;
    if (rounds <= conflicts) throw new LedgerChangedError("changed");
    return rounds;
  };
  return round;
}

describe("retryOnLedgerChange", () => {
  it("returns the first round's result when nothing raced it", async () => {
    expect(await retryOnLedgerChange(flaky(0))).toBe(1);
  });

  it("runs the round again after a conflict", async () => {
    expect(await retryOnLedgerChange(flaky(2))).toBe(3);
  });

  it("gives up after the last try with the conflict", async () => {
    await expect(retryOnLedgerChange(flaky(3))).rejects.toBeInstanceOf(
      LedgerChangedError,
    );
  });

  it("does not retry other errors", async () => {
    let rounds = 0;
    const round = async () => {
      rounds++;
      throw new Error("db down");
    };
    await expect(retryOnLedgerChange(round)).rejects.toThrow("db down");
    expect(rounds).toBe(1);
  });
});
