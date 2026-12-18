/** Fixed decimal places for display only; the maths never sees these strings. */
export const fmt = (n: number, dp: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  });

/** Signed, for gains: "+1,234.00" / "-56.10". */
export const fmtSigned = (n: number, dp: number) =>
  (n > 0 ? "+" : "") + fmt(n, dp);

/** ฿ with sign for gains: "+฿1,234" / "-฿56". */
export const thbSigned = (n: number, dp = 0) =>
  (n < 0 ? "-" : n > 0 ? "+" : "") + "฿" + fmt(Math.abs(n), dp);

/** Fraction → signed percent: 0.092 → "+9.20%". */
export const fmtPct = (fraction: number, dp = 2) =>
  fmtSigned(fraction * 100, dp) + "%";

/** Tailwind colour for a gain/loss number; zero stays neutral. */
export const tone = (n: number) =>
  n > 0 ? "text-gain" : n < 0 ? "text-loss" : "";
