import Client from "@triton-one/yellowstone-grpc";
import * as dotenv from "dotenv";
import bs58 from "bs58";
import { decodeCoordinatorInstruction, formatDecodedInstruction } from "./decoder";

// Load environment variables from .env file
dotenv.config();

// The transaction we're looking for
const TARGET_SIGNATURE = "4z246pQnhwEUCr4yeeD25mpCQL9dFF9yEkMGwiedSw2NthKWQDFJzhszKdCsQwcnxgbMygAyJiW63kw2RcsNyVEW";
const TARGET_SLOT = 391516702;

async function main() {
  const endpoint = process.env.ENDPOINT;
  const xToken = process.env.TOKEN;

  if (!endpoint) {
    console.error("ERROR: ENDPOINT not found in .env file");
    process.exit(1);
  }

  console.log(`Connecting to: ${endpoint}`);
  console.log(`Target transaction: ${TARGET_SIGNATURE}`);
  console.log(`Target slot: ${TARGET_SLOT}`);
  console.log(`Slot range: ${TARGET_SLOT - 5} to ${TARGET_SLOT + 5}\n`);

  const client = new Client(endpoint, xToken, undefined);

  try {
    // Connect to the server
    await client.connect();
    console.log("Connected successfully!\n");

    // Get the version information
    const version = await client.getVersion();
    console.log("Server version:", version);
    console.log();

    // Stream transactions for the slot range
    console.log("Streaming transactions...\n");

    const stream = await client.subscribe();

    let foundTransaction = false;
    let transactionCount = 0;

    // Handle incoming data
    stream.on("data", (data) => {
      if (!data.transaction) {
        return;
      }

      transactionCount++;
      const tx = data.transaction.transaction;

      try {
        // Extract the signature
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

        console.log(`\n${"=".repeat(80)}`);
        console.log(`Transaction ${transactionCount}`);
        console.log(`${"=".repeat(80)}`);
        console.log(`Slot: ${data.transaction.slot}`);
        console.log(`Signature: ${signature}`);

        // Check if this is our target transaction
        if (signature === TARGET_SIGNATURE) {
          foundTransaction = true;
          console.log(`\n🎯 FOUND TARGET TRANSACTION! 🎯\n`);
        }

        // Extract account keys
        const accountKeys = tx.transaction?.message?.accountKeys || [];
        console.log(`\nAccount Keys (${accountKeys.length} total):`);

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

        // Decode instructions
        const instructions = tx.transaction?.message?.instructions || [];
        console.log(`\nInstructions (${instructions.length} total):`);

        for (let i = 0; i < instructions.length; i++) {
          const instruction = instructions[i];
          console.log(`\nInstruction ${i + 1}:`);

          try {
            // Handle instruction data
            let instructionData: Buffer;
            if (instruction.data) {
              if (Buffer.isBuffer(instruction.data)) {
                instructionData = instruction.data;
              } else if (instruction.data.data) {
                instructionData = Buffer.from(instruction.data.data);
              } else {
                console.log("  Could not extract instruction data");
                continue;
              }

              // Try to decode as coordinator instruction
              const decoded = decodeCoordinatorInstruction(instructionData);
              if (decoded) {
                console.log(formatDecodedInstruction(decoded));
              } else {
                console.log(`  Program: ${accountAddresses[instruction.programIdIndex] || "unknown"}`);
                console.log(`  Data: ${instructionData.toString("hex").substring(0, 64)}...`);
              }
            }
          } catch (error) {
            console.log("  Error decoding instruction:", error);
          }
        }

        // Show account balances changes if available
        if (data.transaction.meta) {
          const meta = data.transaction.meta;
          console.log(`\nTransaction Metadata:`);
          console.log(`  Error: ${meta.err || "null (success)"}`);
          console.log(`  Fee: ${meta.fee} lamports`);
          console.log(`  Compute Units: ${meta.computeUnitsConsumed || "N/A"}`);

          // Show balance changes
          if (meta.preBalances && meta.postBalances) {
            console.log(`\nBalance Changes:`);
            for (let i = 0; i < accountAddresses.length; i++) {
              const preBal = meta.preBalances[i] || 0;
              const postBal = meta.postBalances[i] || 0;
              const change = Number(postBal) - Number(preBal);

              if (change !== 0 || i < 5) {  // Show first 5 accounts and any with changes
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

        console.log(`${"=".repeat(80)}\n`);

        // If we found our transaction, we can stop
        if (foundTransaction) {
          console.log("\n✅ Target transaction found and processed. Stopping stream.\n");
          console.log(`Total transactions processed: ${transactionCount}\n`);
          process.exit(0);
        }
      } catch (error) {
        console.error("Error processing transaction:", error);
      }
    });

    stream.on("error", (error) => {
      console.error("\n❌ Stream error:", error);
      process.exit(1);
    });

    stream.on("end", () => {
      console.log("\n📭 Stream ended");
      if (!foundTransaction) {
        console.log("⚠️  Target transaction not found in the specified slot range.\n");
      }
      console.log(`Total transactions processed: ${transactionCount}\n`);
      process.exit(0);
    });

    // Subscribe to transactions in the slot range
    const request = {
      slots: {
        filter_slots: {
          filterByCommitment: false,
        },
      },
      accounts: {},
      transactions: {
        coordinator_txs: {
          vote: false,
          failed: false,
          accountInclude: ["CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN"],
        },
      },
      transactionsStatus: {},
      blocks: {},
      blocksMeta: {},
      entry: {},
      accountsDataSlice: [],
      commitment: 0,
    };

    await new Promise<void>((resolve, reject) => {
      stream.write(request, (err: any) => {
        if (err === null || err === undefined) {
          resolve();
        } else {
          reject(err);
        }
      });
    });

    console.log("✅ Subscription request sent. Waiting for transactions...\n");

  } catch (error) {
    console.error("\n❌ Error:", error);
    process.exit(1);
  } finally {
    // Clean up
    process.exit(0);
  }
}

// Run the main function
main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
