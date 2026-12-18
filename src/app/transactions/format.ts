/** Fixed decimal places for display only; the maths never sees these strings. */
export const fmt = (n: number, dp: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  });

/** Signed, for gains: "+1,234.00" / "-56.10". */
export const fmtSigned = (n: number, dp: number) =>
  (n > 0 ? "+" : "") + fmt(n, dp);
