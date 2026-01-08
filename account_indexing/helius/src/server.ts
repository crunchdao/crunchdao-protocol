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
service.onInstruction(CoordinatorInstruction.ADD_OR_UPDATE_MODEL, (payload) => {
  const signature = payload.transaction.signatures[0];
  console.log("Model added/updated:", signature);

  // Access decoded instruction data (note: keys are in snake_case from Rust)
  if (payload.decodedInstruction) {
    const { data } = payload.decodedInstruction;
    console.log("  Crunch Name:", data._crunch_name);
    console.log("  Model ID:", data.model_id);
    console.log("  Signature:", data.signature);
    if (data.submission_id) console.log("  Submission ID:", data.submission_id);
    if (data.resource_id) console.log("  Resource ID:", data.resource_id);
    if (data.hardware_type) console.log("  Hardware Type:", data.hardware_type);
    if (data.desired_state) console.log("  Desired State:", data.desired_state);
    if (data.metadata) console.log("  Metadata:", data.metadata);
  } else {
    console.log("  (No decoded data available)");
  }
});

service.onInstruction(CoordinatorInstruction.UPSERT_MODEL, (payload) => {
  const signature = payload.transaction.signatures[0];
  console.log("Model upserted:", signature);

  if (payload.decodedInstruction) {
    const { data } = payload.decodedInstruction;
    console.log("  Crunch Name:", data._crunch_name);
    console.log("  Model ID:", data.model_id);
    console.log("  Signature:", data.signature);
    if (data.submission_id) console.log("  Submission ID:", data.submission_id);
    if (data.resource_id) console.log("  Resource ID:", data.resource_id);
    if (data.hardware_type) console.log("  Hardware Type:", data.hardware_type);
    if (data.desired_state) console.log("  Desired State:", data.desired_state);
    if (data.metadata) console.log("  Metadata:", data.metadata);
  } else {
    console.log("  (No decoded data available)");
  }
});

service.onInstruction(CoordinatorInstruction.CREATE_CRUNCH, (payload) => {
  const signature = payload.transaction.signatures[0];
  console.log("Crunch created:", signature);

  if (payload.decodedInstruction) {
    const { data } = payload.decodedInstruction;
    console.log("  Crunch Name:", data.name);
    console.log("  Payout Amount:", data.payout_amount);
    console.log("  Max Models:", data.max_models_per_cruncher);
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
