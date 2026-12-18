import { describe, expect, it } from "vitest";
import { thbSigned } from "./format";

describe("thbSigned", () => {
  it("puts the sign before ฿ and leaves zero unsigned", () => {
    expect(thbSigned(1234.5)).toBe("+฿1,235");
    expect(thbSigned(-56.1, 2)).toBe("-฿56.10");
    expect(thbSigned(0, 2)).toBe("฿0.00");
  });
});
