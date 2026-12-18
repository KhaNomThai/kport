/**
 * Finnhub client. The API key is passed in by server code (refresh.ts,
 * market.ts), never read from a NEXT_PUBLIC_ variable, so it can't end up in
 * the browser. Each parser takes the raw JSON so it can be tested on fixtures.
 */
import type { AssetType } from "@/types/portfolio";

export interface MarketQuote {
  price: number;
  prevClose: number;
  high: number;
  low: number;
  open: number;
  /** Unix seconds of the last trade. */
  time: number;
}

/** Free tier allows ~60 calls/min; a 429 means stop this run and try later. */
export class RateLimitError extends Error {
  constructor() {
    super("Finnhub rate limit reached; try again in a minute.");
  }
}

const TIMEOUT_MS = 8_000;

type Json = Record<string, unknown>;

/** GET https://finnhub.io/api/v1{path}; throws RateLimitError on 429. */
async function finnhubGet(
  path: string,
  apiKey: string,
  fetchFn: typeof fetch,
): Promise<unknown> {
  const res = await fetchFn(`https://finnhub.io/api/v1${path}`, {
    // Header rather than ?token= so the key stays out of URLs and logs.
    headers: { "X-Finnhub-Token": apiKey },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (res.status === 429) throw new RateLimitError();
  if (!res.ok) throw new Error(`Finnhub HTTP ${res.status} for ${path}`);
  return res.json();
}

const num = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** A well-formed https:// link, or "" (the page turns it into an href and reads its hostname). */
function httpsUrl(v: unknown): string {
  try {
    const url = new URL(str(v));
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

/** GET /quote?symbol=X → { c: current, pc: previous close, h, l, o, t, ... } */
export async function getQuote(
  symbol: string,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<MarketQuote> {
  const body = (await finnhubGet(
    `/quote?symbol=${encodeURIComponent(symbol)}`,
    apiKey,
    fetchFn,
  )) as Json;
  const c = Number(body.c);
  const pc = Number(body.pc);
  // Unknown symbols come back as HTTP 200 with zeros, not an error.
  if (!(c > 0)) throw new Error(`No quote for ${symbol}`);
  return {
    price: c,
    prevClose: pc > 0 ? pc : c,
    high: Number(body.h) || c,
    low: Number(body.l) || c,
    open: Number(body.o) || c,
    time: Number(body.t) || 0,
  };
}

export interface SearchResult {
  symbol: string;
  name: string;
  assetType: AssetType;
}

/** GET /search?q=&exchange=US → { result: [{ symbol, description, type }] } */
export function parseSearch(body: unknown): SearchResult[] {
  const list = (body as Json)?.result;
  if (!Array.isArray(list)) return [];
  return (
    list
      .map((r: Json) => ({
        symbol: str(r.symbol),
        name: str(r.description),
        type: str(r.type),
      }))
      // exchange=US already limits the market; keep only what KPort can hold.
      .filter(
        (r) => r.symbol && (r.type === "Common Stock" || r.type === "ETP"),
      )
      .map(({ symbol, name, type }) => ({
        symbol,
        name,
        assetType: type === "ETP" ? "ETF" : "Stock",
      }))
  );
}

export async function searchSymbols(
  query: string,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<SearchResult[]> {
  return parseSearch(
    await finnhubGet(
      `/search?q=${encodeURIComponent(query)}&exchange=US`,
      apiKey,
      fetchFn,
    ),
  );
}

export interface Profile {
  name: string;
  exchange: string;
  industry: string;
  country: string;
  ipo: string;
  /** Millions of USD, as Finnhub reports it. */
  marketCapM: number | null;
  logo: string;
  /** "" unless a valid https:// URL. */
  weburl: string;
}

/** Finnhub's long names → the short ones the ledger uses ("NASDAQ", "NYSE"). */
export function shortExchange(name: string): string {
  if (/nasdaq/i.test(name)) return "NASDAQ";
  if (/new york stock exchange/i.test(name)) return "NYSE";
  return name;
}

/** GET /stock/profile2?symbol=X; ETFs and unknown symbols answer {} → null. */
export function parseProfile(body: unknown): Profile | null {
  const b = (body ?? {}) as Json;
  if (!str(b.name)) return null;
  return {
    name: str(b.name),
    exchange: shortExchange(str(b.exchange)),
    industry: str(b.finnhubIndustry),
    country: str(b.country),
    ipo: str(b.ipo),
    marketCapM: num(b.marketCapitalization),
    logo: str(b.logo),
    weburl: httpsUrl(b.weburl),
  };
}

export async function getProfile(
  symbol: string,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<Profile | null> {
  return parseProfile(
    await finnhubGet(
      `/stock/profile2?symbol=${encodeURIComponent(symbol)}`,
      apiKey,
      fetchFn,
    ),
  );
}

export interface Metrics {
  high52: number | null;
  low52: number | null;
  pe: number | null;
  /** Percent, e.g. 0.42 = 0.42% (Finnhub's unit). */
  dividendYieldPct: number | null;
  beta: number | null;
}

/** GET /stock/metric?metric=all → { metric: { "52WeekHigh", peTTM, ... } } */
export function parseMetrics(body: unknown): Metrics {
  const m = ((body as Json)?.metric ?? {}) as Json;
  return {
    high52: num(m["52WeekHigh"]),
    low52: num(m["52WeekLow"]),
    pe: num(m.peTTM),
    dividendYieldPct: num(m.currentDividendYieldTTM),
    beta: num(m.beta),
  };
}

export async function getMetrics(
  symbol: string,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<Metrics> {
  return parseMetrics(
    await finnhubGet(
      `/stock/metric?symbol=${encodeURIComponent(symbol)}&metric=all`,
      apiKey,
      fetchFn,
    ),
  );
}

export interface NewsItem {
  id: number;
  headline: string;
  source: string;
  url: string;
  /** Unix seconds. */
  datetime: number;
}

/** GET /company-news → newest first; drops items without a link or headline. */
export function parseNews(body: unknown, limit = 10): NewsItem[] {
  if (!Array.isArray(body)) return [];
  return body
    .map((n: Json) => ({
      id: Number(n.id),
      headline: str(n.headline),
      source: str(n.source),
      url: str(n.url),
      datetime: Number(n.datetime) || 0,
    }))
    .filter((n) => n.headline && n.url.startsWith("https://"))
    .sort((a, b) => b.datetime - a.datetime)
    .slice(0, limit);
}

/** News from the last 7 days. `today` is "YYYY-MM-DD". */
export async function getNews(
  symbol: string,
  today: string,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<NewsItem[]> {
  const from = new Date(`${today}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 7);
  return parseNews(
    await finnhubGet(
      `/company-news?symbol=${encodeURIComponent(symbol)}&from=${from.toISOString().slice(0, 10)}&to=${today}`,
      apiKey,
      fetchFn,
    ),
  );
}
