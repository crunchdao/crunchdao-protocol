import express, { Express, Request, Response, NextFunction } from "express";
import bodyParser from "body-parser";
import {
  RawWebhookPayload,
  WebhookHandler,
  InstructionHandler,
  CoordinatorInstruction,
  COORDINATOR_PROGRAM_ID,
} from "./types";
import { decodeInstruction, DecodedInstruction } from "./decoder";

/**
 * Configuration options for the HeliusWebhookService
 */
export interface HeliusWebhookServiceConfig {
  port?: number;
  path?: string;
  authToken?: string;
  logRequests?: boolean;
  programId?: string;
}

/**
 * Service class for consuming Helius webhooks
 * Focused on raw webhooks for CrunchDAO Coordinator Program
 */
export class HeliusWebhookService {
  private app: Express;
  private port: number;
  private path: string;
  private authToken?: string;
  private logRequests: boolean;
  private programId: string;

  private handlers: WebhookHandler[] = [];
  private instructionHandlers: Map<CoordinatorInstruction | "all", InstructionHandler[]> =
    new Map();

  constructor(config: HeliusWebhookServiceConfig = {}) {
    this.port = config.port || 3000;
    this.path = config.path || "/webhook";
    this.authToken = config.authToken;
    this.logRequests = config.logRequests !== false;
    this.programId = config.programId || COORDINATOR_PROGRAM_ID;

    this.app = express();
    this.setupMiddleware();
    this.setupRoutes();
  }

  /**
   * Setup Express middleware
   */
  private setupMiddleware(): void {
    this.app.use(bodyParser.json({ limit: "10mb" }));

    // Request logging middleware
    if (this.logRequests) {
      this.app.use((req: Request, res: Response, next: NextFunction) => {
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
        next();
      });
    }

    // Authentication middleware
    if (this.authToken) {
      this.app.use(this.path, (req: Request, res: Response, next: NextFunction) => {
        const authHeader = req.headers.authorization;
        if (!authHeader || authHeader !== `Bearer ${this.authToken}`) {
          res.status(401).json({ error: "Unauthorized" });
          return;
        }
        next();
      });
    }
  }

  /**
   * Setup webhook routes
   */
  private setupRoutes(): void {
    this.app.post(this.path, async (req: Request, res: Response) => {
      try {
        const payload = req.body;

        // Debug logging (set WEBHOOK_DEBUG=true for verbose logs)
        const debugMode = process.env.WEBHOOK_DEBUG === "true";
        if (debugMode) {
          console.log("=".repeat(80));
          console.log("Received webhook request");
          console.log("Content-Type:", req.headers["content-type"]);
          console.log("Body type:", typeof payload);
          console.log("Body is array:", Array.isArray(payload));

          if (payload && Array.isArray(payload) && payload.length > 0) {
            console.log("Array length:", payload.length);
            console.log("First item keys:", Object.keys(payload[0] || {}));
            console.log("First item sample:");
            console.log(JSON.stringify(payload[0], null, 2));
          }
          console.log("=".repeat(80));
        }

        // Validate payload
        if (!payload) {
          console.error("ERROR: Payload is null or undefined");
          res.status(400).json({ error: "Invalid payload: body is empty" });
          return;
        }

        // Helius might send an array of transactions
        const transactions = Array.isArray(payload) ? payload : [payload];

        if (transactions.length === 0) {
          console.error("ERROR: No transactions in payload");
          res.status(400).json({ error: "Invalid payload: no transactions" });
          return;
        }

        let processedCount = 0;
        let skippedCount = 0;

        // Process each transaction
        for (const tx of transactions) {
          if (!tx) {
            console.warn("Skipping null transaction");
            skippedCount++;
            continue;
          }

          if (!tx.transaction) {
            console.warn("Skipping transaction without transaction field");
            console.warn("Transaction keys:", Object.keys(tx));
            skippedCount++;
            continue;
          }

          await this.processWebhook(tx as RawWebhookPayload);
          processedCount++;
        }

        console.log(`Processed ${processedCount} transactions, skipped ${skippedCount}`);
        res.status(200).json({
          message: "Webhook processed successfully",
          processed: processedCount,
          skipped: skippedCount,
        });
      } catch (error) {
        console.error("Error processing webhook:", error);
        console.error("Stack:", error instanceof Error ? error.stack : "No stack trace");
        res.status(500).json({ error: "Internal server error" });
      }
    });

    // Health check endpoint
    this.app.get("/health", (req: Request, res: Response) => {
      res.status(200).json({ status: "healthy", programId: this.programId });
    });
  }

  /**
   * Process incoming webhook payload
   */
  private async processWebhook(payload: RawWebhookPayload): Promise<void> {
    // Execute generic handlers
    for (const handler of this.handlers) {
      try {
        await handler(payload);
      } catch (error) {
        console.error("Error in webhook handler:", error);
      }
    }

    // Extract and execute instruction-specific handlers
    const result = this.extractInstruction(payload);
    if (result) {
      // Store decoded data on payload for handlers to access
      (payload as any).decodedInstruction = result.decoded;

      // Debug logging
      if (result.decoded) {
        console.log(`Decoded instruction: ${result.decoded.name}`);
        console.log(`Decoded data keys:`, Object.keys(result.decoded.data || {}));
      } else {
        console.log(`Instruction ${result.instruction} - no decoded data (using fallback)`);
      }

      await this.processInstructionHandlers(payload, result.instruction);
    }
  }

  /**
   * Extract and decode instruction from transaction
   */
  private extractInstruction(payload: RawWebhookPayload): {
    instruction: CoordinatorInstruction;
    decoded: DecodedInstruction | null;
  } | null {
    // Check if transaction involves the target program
    const programIds = this.extractProgramIds(payload);
    if (!programIds.includes(this.programId)) {
      return null;
    }

    // Try to decode instruction using IDL
    const decoded = decodeInstruction(payload);
    if (decoded) {
      return {
        instruction: decoded.name,
        decoded,
      };
    }

    // Fallback: parse instruction from log messages
    const instructionLog = payload.meta.logMessages.find((log) =>
      log.includes("Program log: Instruction:")
    );

    if (instructionLog) {
      const match = instructionLog.match(/Program log: Instruction: (\w+)/);
      if (match) {
        const instructionName = match[1];
        const camelCase = instructionName.charAt(0).toLowerCase() + instructionName.slice(1);
        const instruction = Object.values(CoordinatorInstruction).find(
          (inst) => inst === camelCase
        );
        return {
          instruction: instruction || CoordinatorInstruction.UNKNOWN,
          decoded: null,
        };
      }
    }

    return {
      instruction: CoordinatorInstruction.UNKNOWN,
      decoded: null,
    };
  }

  /**
   * Extract program IDs from transaction
   */
  private extractProgramIds(payload: RawWebhookPayload): string[] {
    const programIds = new Set<string>();

    payload.transaction.message.instructions.forEach((instruction) => {
      const programId = payload.transaction.message.accountKeys[instruction.programIdIndex];
      if (programId) {
        programIds.add(programId);
      }
    });

    payload.meta.innerInstructions.forEach((inner) => {
      inner.instructions.forEach((instruction) => {
        const programId = payload.transaction.message.accountKeys[instruction.programIdIndex];
        if (programId) {
          programIds.add(programId);
        }
      });
    });

    return Array.from(programIds);
  }

  /**
   * Process instruction-specific handlers
   */
  private async processInstructionHandlers(
    payload: RawWebhookPayload,
    instruction: CoordinatorInstruction
  ): Promise<void> {
    // Execute handlers for specific instruction
    const specificHandlers = this.instructionHandlers.get(instruction) || [];
    for (const handler of specificHandlers) {
      try {
        await handler(payload);
      } catch (error) {
        console.error(`Error in instruction handler for ${instruction}:`, error);
      }
    }

    // Execute 'all' instruction handlers
    const allHandlers = this.instructionHandlers.get("all") || [];
    for (const handler of allHandlers) {
      try {
        await handler(payload);
      } catch (error) {
        console.error("Error in instruction handler for all types:", error);
      }
    }
  }

  /**
   * Register a webhook handler for all transactions
   */
  public onWebhook(handler: WebhookHandler): void {
    this.handlers.push(handler);
  }

  /**
   * Register a handler for a specific instruction
   * Use 'all' to handle all instructions
   */
  public onInstruction(
    instruction: CoordinatorInstruction | "all",
    handler: InstructionHandler
  ): void {
    if (!this.instructionHandlers.has(instruction)) {
      this.instructionHandlers.set(instruction, []);
    }
    this.instructionHandlers.get(instruction)!.push(handler);
  }

  /**
   * Start the webhook service
   */
  public start(): Promise<void> {
    return new Promise((resolve) => {
      this.app.listen(this.port, () => {
        console.log(`Helius webhook service listening on port ${this.port}`);
        console.log(`Webhook endpoint: http://localhost:${this.port}${this.path}`);
        resolve();
      });
    });
  }

  /**
   * Get the Express app instance (useful for testing or custom middleware)
   */
  public getApp(): Express {
    return this.app;
  }
}
