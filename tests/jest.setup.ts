/**
 * Anchor 0.31.1 still constructs `SendTransactionError` using the legacy
 * `(message: string, logs?: string[])` signature. Newer versions of
 * `@solana/web3.js` expect an options object instead, which causes the
 * constructor to throw `Unknown action 'undefined'`. This runtime patch
 * restores backwards compatibility so Anchor can continue to surface
 * meaningful errors in tests.
 */
import * as web3 from "@solana/web3.js";

const OriginalSendTransactionError = web3.SendTransactionError;

if (
  typeof OriginalSendTransactionError === "function" &&
  OriginalSendTransactionError.length === 1
) {
  class CompatSendTransactionError extends OriginalSendTransactionError {
    constructor(arg0: unknown, logs?: string[]) {
      if (typeof arg0 === "string") {
        // Preserve the original message the old constructor would have exposed.
        super({
          action: "send",
          signature: "" as any,
          transactionMessage: arg0,
          logs,
        });
        this.message = arg0;
      } else {
        super(arg0 as any);
      }
    }
  }

  Object.defineProperty(web3, "SendTransactionError", {
    value: CompatSendTransactionError,
    configurable: true,
    writable: true,
  });
}
