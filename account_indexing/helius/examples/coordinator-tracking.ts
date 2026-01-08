/**
 * Example: Track CrunchDAO Coordinator program transactions
 * This example shows how to monitor specific Coordinator instructions
 */

import {
  HeliusWebhookService,
  CoordinatorInstruction,
  CoordinatorEvent,
  COORDINATOR_PROGRAM_ID,
  isSuccessfulTransaction,
  extractInstructionName,
  extractEvents,
  getAllBalanceChanges,
  getTokenBalanceChanges,
  getExplorerLink,
  formatTimestamp,
  lamportsToSOL,
} from "../src";

// Create the webhook service
const service = new HeliusWebhookService({
  port: 3000,
  path: "/webhook/coordinator",
  logRequests: true,
  programId: COORDINATOR_PROGRAM_ID,
});

// Track crunch lifecycle events
service.onInstruction(CoordinatorInstruction.CREATE_CRUNCH, async (payload) => {
  if (!isSuccessfulTransaction(payload)) {
    console.log("Failed crunch creation:", payload.transaction.signatures[0]);
    return;
  }

  const signature = payload.transaction.signatures[0];
  const timestamp = formatTimestamp(payload.blockTime);

  console.log("=".repeat(80));
  console.log("NEW CRUNCH CREATED");
  console.log(`Signature: ${signature}`);
  console.log(`Slot: ${payload.slot}`);
  console.log(`Timestamp: ${timestamp}`);
  console.log(`Explorer: ${getExplorerLink(signature, "mainnet")}`);
  console.log("=".repeat(80));
});

service.onInstruction(CoordinatorInstruction.START_CRUNCH, async (payload) => {
  if (!isSuccessfulTransaction(payload)) return;

  const events = extractEvents(payload);
  const hasCrunchStarted = events.includes(CoordinatorEvent.CRUNCH_STARTED);

  console.log("=".repeat(80));
  console.log("CRUNCH STARTED");
  console.log(`Signature: ${payload.transaction.signatures[0]}`);
  console.log(`Events: ${events.join(", ")}`);
  console.log(`Confirmed: ${hasCrunchStarted}`);
  console.log("=".repeat(80));
});

service.onInstruction(CoordinatorInstruction.END_CRUNCH, async (payload) => {
  if (!isSuccessfulTransaction(payload)) return;

  const events = extractEvents(payload);
  const hasCrunchEnded = events.includes(CoordinatorEvent.CRUNCH_ENDED);

  console.log("=".repeat(80));
  console.log("CRUNCH ENDED");
  console.log(`Signature: ${payload.transaction.signatures[0]}`);
  console.log(`Events: ${events.join(", ")}`);
  console.log(`Confirmed: ${hasCrunchEnded}`);
  console.log("=".repeat(80));
});

// Track model operations
service.onInstruction(CoordinatorInstruction.UPSERT_MODEL, async (payload) => {
  if (!isSuccessfulTransaction(payload)) return;

  console.log("=".repeat(80));
  console.log("MODEL UPSERTED");
  console.log(`Signature: ${payload.transaction.signatures[0]}`);
  console.log(`Slot: ${payload.slot}`);
  console.log(`Accounts involved: ${payload.transaction.message.accountKeys.length}`);
  console.log("=".repeat(80));
});

// Track checkpoint operations
service.onInstruction(CoordinatorInstruction.CHECKPOINT_INITIALIZE, async (payload) => {
  if (!isSuccessfulTransaction(payload)) return;

  console.log("=".repeat(80));
  console.log("CHECKPOINT INITIALIZED");
  console.log(`Signature: ${payload.transaction.signatures[0]}`);
  console.log("=".repeat(80));
});

service.onInstruction(CoordinatorInstruction.CHECKPOINT_CLAIM, async (payload) => {
  if (!isSuccessfulTransaction(payload)) return;

  const signature = payload.transaction.signatures[0];
  const balanceChanges = getAllBalanceChanges(payload);
  const tokenChanges = getTokenBalanceChanges(payload);

  console.log("=".repeat(80));
  console.log("CHECKPOINT CLAIMED");
  console.log(`Signature: ${signature}`);
  console.log(`Explorer: ${getExplorerLink(signature, "mainnet")}`);

  if (balanceChanges.size > 0) {
    console.log("\nBalance Changes:");
    balanceChanges.forEach((change, account) => {
      if (change !== 0) {
        console.log(`  ${account.substring(0, 8)}...: ${lamportsToSOL(change)} SOL`);
      }
    });
  }

  if (tokenChanges.length > 0) {
    console.log("\nToken Changes:");
    tokenChanges.forEach((change) => {
      console.log(`  Account: ${change.account.substring(0, 8)}...`);
      console.log(`  Mint: ${change.mint.substring(0, 8)}...`);
      console.log(`  Change: ${change.change}`);
    });
  }

  console.log("=".repeat(80));
});

// Track payout operations
service.onInstruction(CoordinatorInstruction.PAYOUT_MARGIN, async (payload) => {
  if (!isSuccessfulTransaction(payload)) return;

  const events = extractEvents(payload);
  const tokenChanges = getTokenBalanceChanges(payload);

  console.log("=".repeat(80));
  console.log("MARGIN PAYOUT");
  console.log(`Signature: ${payload.transaction.signatures[0]}`);
  console.log(`Events: ${events.join(", ")}`);
  console.log(`Token transfers: ${tokenChanges.length}`);
  console.log("=".repeat(80));
});

// Log all instructions
service.onInstruction("all", async (payload) => {
  const instruction = extractInstructionName(payload);
  const success = isSuccessfulTransaction(payload);

  if (!success) {
    console.log(`❌ Failed instruction: ${instruction} - ${payload.transaction.signatures[0]}`);
  }
});

// Start the service
service.start().then(() => {
  console.log("Coordinator tracking service started");
  console.log(`Monitoring program: ${COORDINATOR_PROGRAM_ID}`);
  console.log("\nTracking instructions:");
  console.log("  - CREATE_CRUNCH");
  console.log("  - START_CRUNCH");
  console.log("  - END_CRUNCH");
  console.log("  - UPSERT_MODEL");
  console.log("  - CHECKPOINT_INITIALIZE");
  console.log("  - CHECKPOINT_CLAIM");
  console.log("  - PAYOUT_MARGIN");
});
