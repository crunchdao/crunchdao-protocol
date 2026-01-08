/**
 * Example: Database integration for storing webhook events
 * This demonstrates how to process and store Helius webhook data for Coordinator transactions
 */

import {
  HeliusWebhookService,
  RawWebhookPayload,
  CoordinatorInstruction,
  COORDINATOR_PROGRAM_ID,
  isSuccessfulTransaction,
  extractInstructionName,
  extractEvents,
  getAllBalanceChanges,
  getTokenBalanceChanges,
  formatTimestamp,
} from "../src";

// Mock database interface (replace with your actual database client)
interface DatabaseClient {
  insertTransaction: (data: any) => Promise<void>;
  insertBalanceChange: (data: any) => Promise<void>;
  insertTokenChange: (data: any) => Promise<void>;
  insertEvent: (data: any) => Promise<void>;
}

// Mock database client (replace with your actual implementation)
const db: DatabaseClient = {
  insertTransaction: async (data: any) => {
    console.log("Inserting transaction:", data.signature);
  },
  insertBalanceChange: async (data: any) => {
    console.log(`Balance change: ${data.account} - ${data.change} lamports`);
  },
  insertTokenChange: async (data: any) => {
    console.log(`Token change: ${data.account} - ${data.change} tokens`);
  },
  insertEvent: async (data: any) => {
    console.log(`Event: ${data.event_type} in ${data.signature}`);
  },
};

// Create the webhook service
const service = new HeliusWebhookService({
  port: 3000,
  path: "/webhook",
  logRequests: false, // Disable verbose logging for production
  programId: COORDINATOR_PROGRAM_ID,
});

/**
 * Process and store transaction data
 */
async function processTransaction(payload: RawWebhookPayload): Promise<void> {
  try {
    // Only process successful transactions
    if (!isSuccessfulTransaction(payload)) {
      return;
    }

    const signature = payload.transaction.signatures[0];
    const instruction = extractInstructionName(payload);
    const events = extractEvents(payload);

    // Store the transaction
    await db.insertTransaction({
      signature,
      slot: payload.slot,
      block_time: payload.blockTime,
      timestamp: formatTimestamp(payload.blockTime),
      instruction,
      fee: payload.meta.fee,
      success: true,
      accounts: payload.transaction.message.accountKeys,
      program_id: COORDINATOR_PROGRAM_ID,
    });

    // Store balance changes
    const balanceChanges = getAllBalanceChanges(payload);
    for (const [account, change] of balanceChanges) {
      await db.insertBalanceChange({
        signature,
        account,
        change,
        timestamp: formatTimestamp(payload.blockTime),
      });
    }

    // Store token balance changes
    const tokenChanges = getTokenBalanceChanges(payload);
    for (const change of tokenChanges) {
      await db.insertTokenChange({
        signature,
        account: change.account,
        mint: change.mint,
        change: change.change,
        timestamp: formatTimestamp(payload.blockTime),
      });
    }

    // Store events
    for (const event of events) {
      await db.insertEvent({
        signature,
        event_type: event,
        timestamp: formatTimestamp(payload.blockTime),
      });
    }

    console.log(`Processed transaction: ${signature} (${instruction})`);
  } catch (error) {
    console.error("Error processing transaction:", error);
  }
}

/**
 * Handle crunch creation specifically
 */
async function handleCrunchCreation(payload: RawWebhookPayload): Promise<void> {
  if (!isSuccessfulTransaction(payload)) return;

  // Extract crunch-specific data from accounts
  // You can parse the account data here based on your needs
  console.log("New crunch created:", payload.transaction.signatures[0]);

  // TODO: Store crunch-specific data in database
  // await db.insertCrunch({ ... });
}

/**
 * Handle model upserts specifically
 */
async function handleModelUpsert(payload: RawWebhookPayload): Promise<void> {
  if (!isSuccessfulTransaction(payload)) return;

  // Extract model-specific data
  console.log("Model upserted:", payload.transaction.signatures[0]);

  // TODO: Store model-specific data in database
  // await db.insertModel({ ... });
}

/**
 * Handle checkpoint claims specifically
 */
async function handleCheckpointClaim(payload: RawWebhookPayload): Promise<void> {
  if (!isSuccessfulTransaction(payload)) return;

  const signature = payload.transaction.signatures[0];
  const tokenChanges = getTokenBalanceChanges(payload);

  console.log("Checkpoint claimed:", signature);
  console.log(`Token transfers: ${tokenChanges.length}`);

  // TODO: Store claim-specific data in database
  // await db.insertClaim({ ... });
}

// Register the generic handler for all transactions
service.onWebhook(async (payload) => {
  await processTransaction(payload);
});

// Register instruction-specific handlers
service.onInstruction(CoordinatorInstruction.CREATE_CRUNCH, handleCrunchCreation);
service.onInstruction(CoordinatorInstruction.UPSERT_MODEL, handleModelUpsert);
service.onInstruction(CoordinatorInstruction.CHECKPOINT_CLAIM, handleCheckpointClaim);

service.onInstruction(CoordinatorInstruction.START_CRUNCH, async (payload) => {
  console.log("Crunch started:", payload.transaction.signatures[0]);
});

service.onInstruction(CoordinatorInstruction.END_CRUNCH, async (payload) => {
  console.log("Crunch ended:", payload.transaction.signatures[0]);
});

// Start the service
service.start().then(() => {
  console.log("Database integration service started");
  console.log("Processing and storing Coordinator transactions...");
});

// Graceful shutdown
process.on("SIGINT", () => {
  console.log("\nShutting down gracefully...");
  process.exit(0);
});

process.on("SIGTERM", () => {
  console.log("\nShutting down gracefully...");
  process.exit(0);
});
