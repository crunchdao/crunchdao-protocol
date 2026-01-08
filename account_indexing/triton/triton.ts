import Client from "@triton-one/yellowstone-grpc";
import { SubscribeRequest, CommitmentLevel } from "@triton-one/yellowstone-grpc";

import * as dotenv from "dotenv";
import { decodeCoordinatorInstruction, formatDecodedInstruction } from "./decoder";
import bs58 from "bs58";

// Load environment variables from .env file
dotenv.config();

async function main() {
  const endpoint = process.env.ENDPOINT;
  const xToken = process.env.TOKEN;

  if (!endpoint) {
    console.error("ERROR: ENDPOINT not found in .env file");
    process.exit(1);
  }

  console.log(`Connecting to: ${endpoint}`);

  const client = new Client(endpoint, xToken, undefined);

  // Connect to the server
  await client.connect();
  console.log("Connected successfully!");

  // Get the version information
  const version = await client.getVersion();
  console.log("Version:", version);

  // Create a subscription stream
  const stream = await client.subscribe();

  // Collecting all incoming events
  stream.on("data", (data) => {
    try {
      // Process account updates
      if (data.account) {
        console.log("\n" + "=".repeat(60));
        console.log("ACCOUNT UPDATE");
        console.log("=".repeat(60));
        const accountInfo = data.account.account;

        // Safely extract pubkey
        let accountPubkey = "unknown";
        if (accountInfo.pubkey) {
          if (Buffer.isBuffer(accountInfo.pubkey)) {
            accountPubkey = bs58.encode(accountInfo.pubkey);
          } else if (accountInfo.pubkey.data) {
            accountPubkey = bs58.encode(Buffer.from(accountInfo.pubkey.data));
          }
        }

        console.log(`Account: ${accountPubkey}`);
        console.log(`Lamports: ${accountInfo.lamports}`);

        // Safely extract owner
        if (accountInfo.owner) {
          let owner = "unknown";
          if (Buffer.isBuffer(accountInfo.owner)) {
            owner = bs58.encode(accountInfo.owner);
          } else if (accountInfo.owner.data) {
            owner = bs58.encode(Buffer.from(accountInfo.owner.data));
          }
          console.log(`Owner: ${owner}`);
        }

        console.log(`Data length: ${accountInfo.data?.length || 0} bytes`);
        console.log(`Slot: ${data.account.slot}`);
        console.log("=".repeat(60) + "\n");
      }

      // Process transaction updates
      if (data.transaction) {
        const tx = data.transaction.transaction;

        // Log account keys involved in the transaction
        const accountKeys = tx.transaction.message.accountKeys;
        console.log("\n" + "-".repeat(60));
        console.log("Transaction involves these accounts:");
        accountKeys.forEach((key: any, index: number) => {
          try {
            let pubkey = "unknown";
            if (Buffer.isBuffer(key)) {
              pubkey = bs58.encode(key);
            } else if (key.data) {
              pubkey = bs58.encode(Buffer.from(key.data));
            }
            console.log(`  [${index}] ${pubkey}`);
          } catch (e) {
            console.log(`  [${index}] <error parsing key>`, e);
          }
        });
        console.log("-".repeat(60) + "\n");

        // Decode each instruction in the transaction
        const instructions = tx.transaction.message.instructions;

        for (const instruction of instructions) {
          try {
            // Check if instruction.data exists and has the right format
            if (!instruction.data) {
              continue;
            }

            // Handle both Buffer and object with data property
            let instructionData: Buffer;
            if (Buffer.isBuffer(instruction.data)) {
              instructionData = instruction.data;
            } else if (instruction.data.data) {
              instructionData = Buffer.from(instruction.data.data);
            } else {
              continue;
            }

            const decoded = decodeCoordinatorInstruction(instructionData);

            if (decoded) {
              console.log(formatDecodedInstruction(decoded));

              // Also log slot and signature for reference
              console.log(`Slot: ${data.transaction.slot}`);
              const signature = bs58.encode(Buffer.from(tx.signature.data));
              console.log(`Signature: ${signature}`);
              console.log();
            }
          } catch (error) {
            // Silently skip instructions that fail to decode
            // (they're probably not coordinator instructions)
            console.log("error decoding", error);
          }
        }
      }
    } catch (error) {
      console.error("Error processing data:", error);
    }
  });

  stream.on("error", (error) => {
    console.error("Stream error:", error);
  });

  stream.on("end", () => {
    console.log("Stream ended");
  });

  stream.on("close", () => {
    console.log("Stream closed");
  });

  // Program addresses to monitor
  const COORDINATOR_PROGRAM = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";

  // Create a subscription request for program transactions and accounts
  const request: SubscribeRequest = {
    slots: {},
    accounts: {
      coordinator_accounts: {
        account: [],
        owner: [COORDINATOR_PROGRAM],
        filters: [],
      },
    },
    transactions: {
      coordinator_transactions: {
        accountInclude: [COORDINATOR_PROGRAM],
        accountExclude: [],
        accountRequired: [],
        vote: false, // Exclude vote transactions
      },
    },
    transactionsStatus: {},
    blocks: {},
    blocksMeta: {},
    entry: {},
    accountsDataSlice: [],
    commitment: CommitmentLevel.PROCESSED,
  };

  console.log(`Subscribing to transactions for program: ${COORDINATOR_PROGRAM}`);

  // Sending the subscription request
  await new Promise<void>((resolve, reject) => {
    stream.write(request, (err) => {
      if (err === null || err === undefined) {
        resolve();
      } else {
        reject(err);
      }
    });
  }).catch((reason) => {
    console.error("Failed to send subscription request:", reason);
    throw reason;
  });

  console.log("Subscription active! Listening for account updates...");
}

// Run the main function
main().catch((error) => {
  console.error("Error:", error);
  process.exit(1);
});
