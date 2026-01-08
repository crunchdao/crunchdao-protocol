/**
 * Helius Webhook Server
 * Main entry point for running the webhook service
 */

import {
  HeliusWebhookService,
  CoordinatorInstruction,
  COORDINATOR_PROGRAM_ID,
  logPayload,
  extractInstructionName,
} from "./index";

// Load configuration from environment variables
const PORT = parseInt(process.env.WEBHOOK_PORT || "3000", 10);
const PATH = process.env.WEBHOOK_PATH || "/webhook";
const AUTH_TOKEN = process.env.WEBHOOK_AUTH_TOKEN;
const PROGRAM_ID = process.env.COORDINATOR_PROGRAM_ID || COORDINATOR_PROGRAM_ID;

// Create the webhook service
const service = new HeliusWebhookService({
  port: PORT,
  path: PATH,
  authToken: AUTH_TOKEN,
  logRequests: true,
  programId: PROGRAM_ID,
});

// Handle all webhooks
service.onWebhook((payload) => {
  console.log("Received Coordinator transaction:");
  logPayload(payload);
});

// Handle all instructions
service.onInstruction("all", (payload) => {
  const instruction = extractInstructionName(payload);
  console.log(`Instruction executed: ${instruction}`);
});

// Example: Handle specific instructions with decoded data
service.onInstruction(CoordinatorInstruction.UPSERT_MODEL, (payload) => {
  const signature = payload.transaction.signatures[0];
  console.log("Model upserted:", signature);

  // Access decoded instruction data
  if (payload.decodedInstruction) {
    const { data } = payload.decodedInstruction;
    console.log("  Model ID:", data.modelId);
    if (data.submissionId) console.log("  Submission ID:", data.submissionId);
    if (data.resourceId) console.log("  Resource ID:", data.resourceId);
    if (data.hardwareType) console.log("  Hardware Type:", data.hardwareType);
    if (data.desiredState) console.log("  Desired State:", data.desiredState);
  }
});

service.onInstruction(CoordinatorInstruction.CREATE_CRUNCH, (payload) => {
  const signature = payload.transaction.signatures[0];
  console.log("Crunch created:", signature);

  if (payload.decodedInstruction) {
    const { data } = payload.decodedInstruction;
    console.log("  Crunch Name:", data.name);
    console.log("  Payout Amount:", data.payoutAmount);
    console.log("  Max Models:", data.maxModelsPerCruncher);
  }
});

// Start the service
service.start().then(() => {
  console.log("Helius webhook service started successfully");
  console.log(`Monitoring Coordinator program: ${PROGRAM_ID}`);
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
