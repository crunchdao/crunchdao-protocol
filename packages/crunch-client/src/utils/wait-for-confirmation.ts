import { Connection, Commitment, SignatureStatus } from "@solana/web3.js";

const COMMITMENT_PROGRESS: Commitment[] = ["processed", "confirmed", "finalized"] as const;

export type WaitForConfirmationOptions = {
  timeoutMs?: number;
  commitment?: Commitment;
  initialDelayMs?: number;
  maxDelayMs?: number;
  backoffMultiplier?: number;
};

/**
 * Dedup map: ensures only one polling loop per signature.
 * All callers awaiting the same signature share the same Promise.
 */
const inFlight = new Map<string, Promise<SignatureStatus>>();

/**
 * Waits for confirmation of a Solana transaction with exponential backoff.
 *
 * This function is deduplicated per signature: for each signature, only one polling loop is active, shared among all concurrent callers.
 *
 * @param {string} signature The signature of the Solana transaction to wait for.
 * @param {Connection} connection Solana connection instance.
 * @param {WaitForConfirmationOptions} [opts] Configuration options: timeout, commitment level, interval, backoff, etc.
 * @returns {Promise<SignatureStatus>} The confirmation status (resolved when the target confirmation is reached, rejected on error or timeout).
 */
export function waitForConfirmation(
  signature: string,
  connection: Connection,
  opts: WaitForConfirmationOptions = {}
): Promise<SignatureStatus> {
  const key = signature;

  if (!inFlight.has(key)) {
    const p = _waitForConfirmationCore(signature, connection, opts).finally(() => {
      inFlight.delete(key);
    });
    inFlight.set(key, p);
  } else {
    console.warn(`waitForConfirmation(${signature}) already in flight`);
  }

  return inFlight.get(key)!;
}

/** Core logic (executed at most once per signature thanks to the singleton above) */
async function _waitForConfirmationCore(
  signature: string,
  connection: Connection,
  opts: WaitForConfirmationOptions
): Promise<SignatureStatus> {
  const {
    timeoutMs = 30_000,
    commitment = "confirmed",
    initialDelayMs = 300,
    maxDelayMs = 4_000,
    backoffMultiplier = 1.5,
  } = opts;

  const targetIdx = COMMITMENT_PROGRESS.indexOf(commitment);
  if (targetIdx === -1) throw new Error(`Unknown commitment: ${commitment}`);

  const start = Date.now();
  const deadline = start + timeoutMs;

  let delayMs = initialDelayMs;
  let lastSeenIdx = -1; // -1: nothing observed yet

  while (true) {
    if (Date.now() > deadline) {
      throw new Error(`Transaction confirmation timed out waiting for ${commitment} confirmation`);
    }

    const { value } = await connection.getSignatureStatuses([signature]);
    const status = value[0];

    if (status) {
      if (status.err) {
        throw new Error(`Transaction failed: ${JSON.stringify(status.err)}`);
      }

      const current = (status.confirmationStatus ?? "processed") as Commitment;
      const currentIdx = COMMITMENT_PROGRESS.indexOf(current);

      if (currentIdx >= targetIdx) {
        return status;
      }

      if (currentIdx > lastSeenIdx) {
        lastSeenIdx = currentIdx;
        delayMs = initialDelayMs;
      }
    }

    await sleep(delayMs);
    delayMs = Math.min(maxDelayMs, Math.ceil(delayMs * backoffMultiplier));
  }
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}
