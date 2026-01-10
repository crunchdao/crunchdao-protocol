import Client from "@triton-one/yellowstone-grpc";
import { SubscribeRequest, CommitmentLevel } from "@triton-one/yellowstone-grpc";
import * as dotenv from "dotenv";
import { decodeCoordinatorInstruction, formatDecodedInstruction } from "./decoder";
import bs58 from "bs58";

// Load environment variables from .env file
dotenv.config();

// The transaction we're looking for
const TARGET_SIGNATURE = "4z246pQnhwEUCr4yeeD25mpCQL9dFF9yEkMGwiedSw2NthKWQDFJzhszKdCsQwcnxgbMygAyJiW63kw2RcsNyVEW";
const TARGET_SLOT = 391516702;

async function main() {
  const endpoint = process.env.ENDPOINT_OLDFAITHFUL;
  const xToken = process.env.TOKEN_OLDFAITHFUL;

  if (!endpoint) {
    console.error("ERROR: ENDPOINT_OLDFAITHFUL not found in .env file");
    process.exit(1);
  }

  console.log(`Connecting to Old Faithful: ${endpoint}`);
  console.log(`Target transaction: ${TARGET_SIGNATURE}`);
  console.log(`Target slot: ${TARGET_SLOT}`);
  console.log(`Slot range: ${TARGET_SLOT - 5} to ${TARGET_SLOT + 5}\n`);

  const client = new Client(endpoint, xToken, undefined);

  // Connect to the server
  await client.connect();
  console.log("Connected successfully!");

  // Get the version information
  const version = await client.getVersion();
  console.log("Version:", version);
  console.log();

  // Create a subscription stream
  const stream = await client.subscribe();

  let foundTransaction = false;
  let transactionCount = 0;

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
        transactionCount++;
        const tx = data.transaction.transaction;

        // Extract signature
        let signature = "unknown";
        try {
          if (tx.signature) {
            if (Buffer.isBuffer(tx.signature)) {
              signature = bs58.encode(tx.signature);
            } else if (tx.signature.data) {
              signature = bs58.encode(Buffer.from(tx.signature.data));
            }
          }
        } catch (e) {
          console.error("Error extracting signature:", e);
        }

        console.log("\n" + "=".repeat(80));
        console.log(`Transaction ${transactionCount}`);
        console.log("=".repeat(80));
        console.log(`Slot: ${data.transaction.slot}`);
        console.log(`Signature: ${signature}`);

        // Check if this is our target transaction
        if (signature === TARGET_SIGNATURE) {
          foundTransaction = true;
          console.log(`\n🎯 FOUND TARGET TRANSACTION! 🎯\n`);
        }

        // Log account keys involved in the transaction
        const accountKeys = tx.transaction.message.accountKeys;
        console.log(`\nAccount keys (${accountKeys.length} total):`);

        const accountAddresses: string[] = [];
        accountKeys.forEach((key: any, index: number) => {
          try {
            let pubkey = "unknown";
            if (Buffer.isBuffer(key)) {
              pubkey = bs58.encode(key);
            } else if (key.data) {
              pubkey = bs58.encode(Buffer.from(key.data));
            }
            accountAddresses.push(pubkey);
            console.log(`  [${index}] ${pubkey}`);
          } catch (e) {
            console.log(`  [${index}] <error parsing key>`, e);
          }
        });

        // Decode each instruction in the transaction
        const instructions = tx.transaction.message.instructions;
        console.log(`\nInstructions (${instructions.length} total):`);

        for (let i = 0; i < instructions.length; i++) {
          const instruction = instructions[i];
          console.log(`\nInstruction ${i + 1}:`);

          try {
            // Check if instruction.data exists and has the right format
            if (!instruction.data) {
              console.log("  No instruction data");
              continue;
            }

            // Handle both Buffer and object with data property
            let instructionData: Buffer;
            if (Buffer.isBuffer(instruction.data)) {
              instructionData = instruction.data;
            } else if (instruction.data.data) {
              instructionData = Buffer.from(instruction.data.data);
            } else {
              console.log("  Could not extract instruction data");
              continue;
            }

            const decoded = decodeCoordinatorInstruction(instructionData);

            if (decoded) {
              console.log(formatDecodedInstruction(decoded));
            } else {
              const programId = accountAddresses[instruction.programIdIndex] || "unknown";
              console.log(`  Program: ${programId}`);
              console.log(`  Data: ${instructionData.toString("hex").substring(0, 64)}...`);
            }
          } catch (error) {
            console.log("  Error decoding instruction:", error);
          }
        }

        // Show metadata if available
        if (data.transaction.meta) {
          const meta = data.transaction.meta;
          console.log(`\nTransaction Metadata:`);
          console.log(`  Error: ${meta.err || "null (success)"}`);
          console.log(`  Fee: ${meta.fee} lamports`);
          console.log(`  Compute Units: ${meta.computeUnitsConsumed || "N/A"}`);

          // Show balance changes
          if (meta.preBalances && meta.postBalances) {
            console.log(`\nBalance Changes:`);
            for (let i = 0; i < Math.min(accountAddresses.length, meta.preBalances.length); i++) {
              const preBal = meta.preBalances[i] || 0;
              const postBal = meta.postBalances[i] || 0;
              const change = Number(postBal) - Number(preBal);

              if (change !== 0) {
                const changeStr = change > 0 ? `+${change}` : `${change}`;
                console.log(`  [${i}] ${accountAddresses[i]}: ${preBal} -> ${postBal} (${changeStr})`);
              }
            }
          }

          // Show log messages
          if (meta.logMessages && meta.logMessages.length > 0) {
            console.log(`\nLog Messages:`);
            meta.logMessages.forEach((msg: string) => {
              console.log(`  ${msg}`);
            });
          }
        }

        console.log("=".repeat(80) + "\n");

        // If we found our transaction, we can stop
        if (foundTransaction) {
          console.log("\n✅ Target transaction found and processed!");
          console.log(`Total transactions processed: ${transactionCount}\n`);
          process.exit(0);
        }
      }
    } catch (error) {
      console.error("Error processing data:", error);
    }
  });

  stream.on("error", (error) => {
    console.error("Stream error:", error);
    process.exit(1);
  });

  stream.on("end", () => {
    console.log("\nStream ended");
    if (!foundTransaction) {
      console.log("⚠️  Target transaction not found in the specified slot range.");
    }
    console.log(`Total transactions processed: ${transactionCount}\n`);
    process.exit(0);
  });

  stream.on("close", () => {
    console.log("Stream closed");
  });

  // Program addresses to monitor
  const COORDINATOR_PROGRAM = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";

  // Create a subscription request with SLOT RANGE for historical data
  // Adding start_slot and end_slot as per Old Faithful documentation
  const request: any = {
    start_slot: TARGET_SLOT - 5,
    end_slot: TARGET_SLOT + 5,
    slots: {
      filter_slots: {
        filterByCommitment: false,
      },
    },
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
  console.log(`With slot range: ${TARGET_SLOT - 5} to ${TARGET_SLOT + 5}`);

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

  console.log("Subscription active! Listening for transactions...\n");

  // Set a timeout to exit if nothing is found
  setTimeout(() => {
    if (!foundTransaction) {
      console.log("\n⏱️  Timeout reached. Transaction not found.");
      console.log(`Total transactions processed: ${transactionCount}`);
      process.exit(0);
    }
  }, 30000); // 30 second timeout
}

// Run the main function
main().catch((error) => {
  console.error("Error:", error);
  process.exit(1);
});
