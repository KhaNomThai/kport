import { describe, expect, it } from "vitest";
import {
  isPlaceholderEmail,
  parseIdentifier,
  placeholderEmail,
  Username,
} from "./username";

describe("username", () => {
  it("normalises case and whitespace", () => {
    expect(Username.parse("  Kulac_01 ")).toBe("kulac_01");
  });

  it("rejects bad usernames", () => {
    for (const bad of ["ab", "a".repeat(21), "with space", "dot.name", "ไทย"])
      expect(Username.safeParse(bad).success).toBe(false);
  });

  it("parses the login identifier", () => {
    expect(parseIdentifier("Kulac")).toEqual({
      kind: "username",
      username: "kulac",
    });
    expect(parseIdentifier(" Me@Mail.com ")).toEqual({
      kind: "email",
      email: "me@mail.com",
    });
    expect(parseIdentifier("not@valid")).toBeNull();
    expect(parseIdentifier("x")).toBeNull();
  });

  it("recognises placeholder emails", () => {
    expect(isPlaceholderEmail(placeholderEmail("kulac"))).toBe(true);
    expect(isPlaceholderEmail("me@mail.com")).toBe(false);
    expect(isPlaceholderEmail(undefined)).toBe(true);
  });
});
