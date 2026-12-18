import { describe, expect, it, vi } from "vitest";
import {
  RateLimitError,
  getNews,
  parseMetrics,
  parseNews,
  parseProfile,
  parseSearch,
  searchSymbols,
  shortExchange,
} from "./finnhub";

// Fixtures trimmed from real Finnhub answers (2026-12-18).
const SEARCH = {
  count: 3,
  result: [
    {
      description: "VANGUARD S&P 500 ETF",
      displaySymbol: "VOO",
      symbol: "VOO",
      type: "ETP",
    },
    {
      description: "NVIDIA CORP",
      displaySymbol: "NVDA",
      symbol: "NVDA",
      type: "Common Stock",
    },
    {
      description: "SOME WARRANT",
      displaySymbol: "XYZW",
      symbol: "XYZW",
      type: "Warrant",
    },
  ],
};
const PROFILE = {
  country: "US",
  exchange: "NASDAQ NMS - GLOBAL MARKET",
  finnhubIndustry: "Semiconductors",
  ipo: "1999-01-22",
  marketCapitalization: 3306479.97,
  name: "NVIDIA Corporation",
  ticker: "NVDA",
  weburl: "https://www.nvidia.com",
};

const fakeFetch = (body: unknown, status = 200) =>
  vi.fn(
    async () => new Response(JSON.stringify(body), { status }),
  ) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

describe("search", () => {
  it("keeps stocks and ETFs only, mapping ETP to ETF", () => {
    expect(parseSearch(SEARCH)).toEqual([
      { symbol: "VOO", name: "VANGUARD S&P 500 ETF", assetType: "ETF" },
      { symbol: "NVDA", name: "NVIDIA CORP", assetType: "Stock" },
    ]);
  });

  it("asks for the US market only", async () => {
    const f = fakeFetch(SEARCH);
    await searchSymbols("s&p", "k", f);
    const [url] = f.mock.calls[0] as [string];
    expect(url).toBe("https://finnhub.io/api/v1/search?q=s%26p&exchange=US");
  });

  it("survives an unexpected body", () => {
    expect(parseSearch({})).toEqual([]);
    expect(parseSearch(null)).toEqual([]);
  });

  it("throws RateLimitError on 429", async () => {
    await expect(
      searchSymbols("a", "k", fakeFetch({}, 429)),
    ).rejects.toBeInstanceOf(RateLimitError);
  });
});

describe("profile", () => {
  it("maps fields and shortens the exchange", () => {
    expect(parseProfile(PROFILE)).toMatchObject({
      name: "NVIDIA Corporation",
      exchange: "NASDAQ",
      industry: "Semiconductors",
      marketCapM: 3306479.97,
    });
  });

  it("keeps only a valid https website (the page reads its hostname)", () => {
    const site = (weburl: unknown) =>
      parseProfile({ ...PROFILE, weburl })?.weburl;
    expect(site("https://www.nvidia.com/")).toBe("https://www.nvidia.com/");
    expect(site("https://")).toBe(""); // new URL() would throw on the page
    expect(site("http://www.nvidia.com/")).toBe("");
    expect(site("javascript:alert(1)")).toBe("");
    expect(site(42)).toBe("");
  });

  it("is null for ETFs (Finnhub answers {})", () => {
    expect(parseProfile({})).toBeNull();
  });

  it("shortens NYSE and leaves others alone", () => {
    expect(shortExchange("NEW YORK STOCK EXCHANGE, INC.")).toBe("NYSE");
    expect(shortExchange("NYSE ARCA")).toBe("NYSE ARCA");
  });
});

describe("metrics", () => {
  it("reads the few stats the quote page shows; missing ones are null", () => {
    expect(
      parseMetrics({
        metric: {
          "52WeekHigh": 243.37,
          "52WeekLow": 118.25,
          peTTM: 13.08,
          beta: 2.42,
        },
      }),
    ).toEqual({
      high52: 243.37,
      low52: 118.25,
      pe: 13.08,
      dividendYieldPct: null,
      beta: 2.42,
    });
  });
});

describe("news", () => {
  it("sorts newest first, drops non-https links, and caps the list", () => {
    const item = (id: number, datetime: number, url = "https://x.test/a") => ({
      id,
      datetime,
      headline: `h${id}`,
      source: "Yahoo",
      url,
    });
    const out = parseNews(
      [item(1, 100), item(2, 300), item(3, 200, "javascript:alert(1)")],
      5,
    );
    expect(out.map((n) => n.id)).toEqual([2, 1]);
    expect(parseNews([item(1, 1), item(2, 2), item(3, 3)], 2)).toHaveLength(2);
  });

  it("asks for the 7 days up to today", async () => {
    const f = fakeFetch([]);
    await getNews("NVDA", "2026-03-03", "k", f);
    const [url] = f.mock.calls[0] as [string];
    expect(url).toContain("from=2026-02-24&to=2026-03-03");
  });
});
