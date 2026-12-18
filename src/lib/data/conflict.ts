/** Another write reached the ledger after it was read: read and check again. */
export class LedgerChangedError extends Error {}

/**
 * Runs `round` (read → check → write) again while it hits LedgerChangedError,
 * at most `tries` times. Each round re-reads, so the check always runs on the
 * ledger the write will land on. The last conflict is thrown to the caller.
 */
export async function retryOnLedgerChange<T>(
  round: () => Promise<T>,
  tries = 3,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await round();
    } catch (e) {
      if (!(e instanceof LedgerChangedError) || attempt >= tries) throw e;
    }
  }
}
