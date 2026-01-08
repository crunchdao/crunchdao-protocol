/**
 * Basic usage example of the Helius Webhook Service
 * Configured for CrunchDAO Coordinator Program
 */

import {
  HeliusWebhookService,
  CoordinatorInstruction,
  COORDINATOR_PROGRAM_ID,
  logPayload,
  extractInstructionName,
  extractEvents,
} from "../src";

// Create the webhook service
const service = new HeliusWebhookService({
  port: 3000,
  path: "/webhook",
  authToken: process.env.WEBHOOK_AUTH_TOKEN, // Optional: Add authentication
  logRequests: true,
  programId: COORDINATOR_PROGRAM_ID, // Target the Coordinator program
});

// Handle all webhooks (all transactions involving the Coordinator program)
service.onWebhook((payload) => {
  console.log("Received Coordinator transaction:");
  logPayload(payload);
});

// Handle specific instructions
service.onInstruction(CoordinatorInstruction.CREATE_CRUNCH, (payload) => {
  console.log("New Crunch created!");
  console.log(`Signature: ${payload.transaction.signatures[0]}`);
  console.log(`Slot: ${payload.slot}`);
});

service.onInstruction(CoordinatorInstruction.START_CRUNCH, (payload) => {
  console.log("Crunch started!");
  console.log(`Signature: ${payload.transaction.signatures[0]}`);

  // Extract events
  const events = extractEvents(payload);
  console.log(`Events emitted: ${events.join(", ")}`);
});

service.onInstruction(CoordinatorInstruction.UPSERT_MODEL, (payload) => {
  console.log("Model upserted!");
  console.log(`Signature: ${payload.transaction.signatures[0]}`);
});

service.onInstruction(CoordinatorInstruction.CHECKPOINT_CLAIM, (payload) => {
  console.log("Checkpoint claimed!");
  const signature = payload.transaction.signatures[0];
  console.log(`Signature: ${signature}`);
  console.log(`Explorer: https://explorer.solana.com/tx/${signature}`);
});

// Handle all instructions
service.onInstruction("all", (payload) => {
  const instruction = extractInstructionName(payload);
  console.log(`Instruction executed: ${instruction}`);
});

// Start the service
service.start().then(() => {
  console.log("Helius webhook service started successfully");
  console.log(`Monitoring Coordinator program: ${COORDINATOR_PROGRAM_ID}`);
});
