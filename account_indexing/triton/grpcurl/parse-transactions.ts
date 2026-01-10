import { readFileSync } from "fs";
import bs58 from "bs58";
import { Transaction, VersionedTransaction } from "@solana/web3.js";

// Target transaction
const TARGET_SIGNATURE = "4z246pQnhwEUCr4yeeD25mpCQL9dFF9yEkMGwiedSw2NthKWQDFJzhszKdCsQwcnxgbMygAyJiW63kw2RcsNyVEW";
const TARGET_SLOT = 391516702;

interface TransactionResponse {
  transaction?: {
    transaction: string; // base64 encoded
    meta: string; // base64 encoded
    index: string;
  };
  slot: string;
  blockTime: string;
  index: string;
}

function main() {
  console.log("Parsing Old Faithful Transaction Stream");
  console.log("=========================================\n");

  // Read the JSON file
  const filename = `transactions_slot_${TARGET_SLOT}.json`;
  const content = readFileSync(filename, "utf-8");

  // Split by newlines and parse each JSON object
  const lines = content.trim().split("\n");
  const transactions: TransactionResponse[] = [];

  for (const line of lines) {
    if (line.trim()) {
      try {
        const tx = JSON.parse(line);
        if (tx.transaction && tx.slot === String(TARGET_SLOT)) {
          transactions.push(tx);
        }
      } catch (e) {
        // Skip invalid JSON lines
      }
    }
  }

  console.log(`Found ${transactions.length} transactions at slot ${TARGET_SLOT}\n`);

  let foundTarget = false;

  // Process each transaction
  for (let i = 0; i < transactions.length; i++) {
    const txResponse = transactions[i];

    try {
      // Decode the base64 transaction
      const txBuffer = Buffer.from(txResponse.transaction!.transaction, "base64");

      // Try to parse as VersionedTransaction
      let signature: string;
      let accountKeys: string[] = [];

      try {
        const versionedTx = VersionedTransaction.deserialize(txBuffer);
        signature = bs58.encode(versionedTx.signatures[0]);
        accountKeys = versionedTx.message.staticAccountKeys.map((k) => k.toBase58());
      } catch (e) {
        // Try legacy transaction
        const legacyTx = Transaction.from(txBuffer);
        if (legacyTx.signatures.length > 0 && legacyTx.signatures[0].signature) {
          signature = bs58.encode(legacyTx.signatures[0].signature);
        } else {
          continue;
        }
        accountKeys = legacyTx.instructions.flatMap((ix) =>
          ix.keys.map((k) => k.pubkey.toBase58())
        );
      }

      // Check if this is our target transaction
      if (signature === TARGET_SIGNATURE) {
        foundTarget = true;
        console.log("🎯 FOUND TARGET TRANSACTION! 🎯\n");
        console.log("=".repeat(80));
        console.log(`Signature: ${signature}`);
        console.log(`Slot: ${txResponse.slot}`);
        console.log(`Block Time: ${new Date(parseInt(txResponse.blockTime) * 1000).toISOString()}`);
        console.log(`Index: ${txResponse.index}`);
        console.log("=".repeat(80));
        console.log(`\nAccount Keys (${accountKeys.length} total):`);
        accountKeys.forEach((key, idx) => {
          console.log(`  [${idx}] ${key}`);
        });
        console.log("\n" + "=".repeat(80));
        console.log("✅ Transaction data successfully retrieved via Old Faithful gRPC!");
        console.log("=".repeat(80) + "\n");
        break;
      }
    } catch (error) {
      // Skip transactions that fail to decode
      console.error(`Error decoding transaction ${i}:`, error);
    }
  }

  if (!foundTarget) {
    console.log("⚠️  Target transaction not found in the response.");
    console.log(`Searched through ${transactions.length} transactions at slot ${TARGET_SLOT}`);
  }
}

try {
  main();
} catch (error) {
  console.error("Fatal error:", error);
  process.exit(1);
}
