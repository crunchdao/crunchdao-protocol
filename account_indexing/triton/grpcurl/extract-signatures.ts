import { readFileSync } from "fs";
import bs58 from "bs58";
import { VersionedTransaction } from "@solana/web3.js";

const TARGET_SLOT = 391516702;

interface TransactionResponse {
  transaction?: {
    transaction: string;
    meta: string;
    index: string;
  };
  slot: string;
  blockTime: string;
  index: string;
}

function main() {
  console.log("Extracting Transaction Signatures");
  console.log("=================================\n");

  const filename = `transactions_slot_${TARGET_SLOT}.json`;
  const content = readFileSync(filename, "utf-8");
  const lines = content.trim().split("\n");

  const signaturesBySlot = new Map<string, string[]>();
  let totalExtracted = 0;
  let errors = 0;

  for (const line of lines) {
    if (!line.trim()) continue;

    try {
      const txResponse: TransactionResponse = JSON.parse(line);
      if (!txResponse.transaction) continue;

      const slot = txResponse.slot;
      const txBuffer = Buffer.from(txResponse.transaction.transaction, "base64");

      try {
        // Try to deserialize as VersionedTransaction
        const versionedTx = VersionedTransaction.deserialize(txBuffer);
        const signature = bs58.encode(versionedTx.signatures[0]);

        if (!signaturesBySlot.has(slot)) {
          signaturesBySlot.set(slot, []);
        }
        signaturesBySlot.get(slot)!.push(signature);
        totalExtracted++;
      } catch (e) {
        errors++;
      }
    } catch (error) {
      errors++;
    }
  }

  console.log(`Total signatures extracted: ${totalExtracted}`);
  console.log(`Errors: ${errors}\n`);

  // Sort slots and show samples
  const sortedSlots = Array.from(signaturesBySlot.keys()).sort();

  console.log("Signatures by Slot:");
  console.log("=".repeat(80));

  for (const slot of sortedSlots) {
    const signatures = signaturesBySlot.get(slot)!;
    console.log(`\nSlot ${slot}: ${signatures.length} transactions`);

    // Show first 3 signatures for each slot
    const samplesToShow = Math.min(3, signatures.length);
    for (let i = 0; i < samplesToShow; i++) {
      const sig = signatures[i];
      console.log(`  ${i + 1}. ${sig}`);
      console.log(`     https://explorer.solana.com/tx/${sig}`);
    }

    if (signatures.length > 3) {
      console.log(`  ... and ${signatures.length - 3} more`);
    }

    // Special attention to target slot
    if (slot === String(TARGET_SLOT)) {
      console.log(`\n  🎯 TARGET SLOT - All ${signatures.length} signatures:`);
      signatures.forEach((sig, idx) => {
        console.log(`  ${idx + 1}. ${sig}`);
      });
    }
  }

  console.log("\n" + "=".repeat(80));
  console.log("\nTo view all signatures for a specific slot, check the transactions file.");
}

try {
  main();
} catch (error) {
  console.error("Fatal error:", error);
  process.exit(1);
}
