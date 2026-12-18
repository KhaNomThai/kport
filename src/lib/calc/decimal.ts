import Decimal from "decimal.js";

/**
 * Engine-local Decimal with extra precision. Binary floats can't represent
 * 0.1 or 32.48 exactly, and errors compound over many fractional-share trades;
 * decimal maths keeps every intermediate exact (to 40 significant digits).
 * Values convert back to `number` only when leaving the engine.
 */
export const D = Decimal.clone({ precision: 40 });
export type Dec = Decimal;

export const ZERO = new D(0);

/** a / b, or 0 when b is 0 (empty portfolio, zero cost). */
export function safeDiv(a: Dec, b: Dec): Dec {
  return b.isZero() ? ZERO : a.div(b);
}
