import { beforeEach, describe, expect, it, vi } from "vitest";

// The module talks to Next's request headers and the admin client: fake both.
const rpc = vi.fn();
let requestHeaders = new Headers();
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc }),
}));

const { allowAttempt } = await import("./rate-limit");

describe("allowAttempt", () => {
  beforeEach(() => {
    rpc.mockReset();
    requestHeaders = new Headers();
  });

  it("counts the attempt under the visitor's first forwarded IP", async () => {
    requestHeaders.set("x-forwarded-for", "203.0.113.7, 10.0.0.1");
    rpc.mockResolvedValue({ data: true, error: null });
    expect(await allowAttempt("sign-in")).toBe(true);
    expect(rpc).toHaveBeenCalledWith("hit_rate_limit", {
      p_key: "sign-in:203.0.113.7",
      p_max: 10,
      p_window_seconds: 300,
    });
  });

  it("refuses once the database says the limit is passed", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await allowAttempt("sign-up")).toBe(false);
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_key: "sign-up:unknown" });
  });

  it("allows the attempt when the check itself fails (fail open)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { message: "no function" } });
    expect(await allowAttempt("sign-in")).toBe(true);
  });
});
