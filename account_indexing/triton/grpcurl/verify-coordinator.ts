import { readFileSync } from "fs";
import bs58 from "bs58";
import { Transaction, VersionedTransaction } from "@solana/web3.js";

const COORDINATOR_PROGRAM = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";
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
  console.log("Verifying Coordinator Program in Transactions");
  console.log("=============================================\n");

  const filename = `transactions_slot_${TARGET_SLOT}.json`;
  const content = readFileSync(filename, "utf-8");

  const lines = content.trim().split("\n");
  let totalChecked = 0;
  let containsCoordinator = 0;
  let missingCoordinator = 0;
  let parseErrors = 0;

  for (const line of lines) {
    if (!line.trim()) continue;

    try {
      const txResponse: TransactionResponse = JSON.parse(line);
      if (!txResponse.transaction) continue;

      totalChecked++;

      // Decode the base64 transaction
      const txBuffer = Buffer.from(txResponse.transaction.transaction, "base64");

      let accountKeys: string[] = [];

      try {
        const versionedTx = VersionedTransaction.deserialize(txBuffer);
        accountKeys = versionedTx.message.staticAccountKeys.map((k) => k.toBase58());
      } catch (e) {
        try {
          const legacyTx = Transaction.from(txBuffer);
          accountKeys = [
            ...legacyTx.instructions.map(ix => ix.programId.toBase58()),
            ...legacyTx.instructions.flatMap(ix => ix.keys.map(k => k.pubkey.toBase58()))
          ];
        } catch (e2) {
          parseErrors++;
          continue;
        }
      }

      // Check if Coordinator program is in account keys
      if (accountKeys.includes(COORDINATOR_PROGRAM)) {
        containsCoordinator++;
      } else {
        missingCoordinator++;
        if (missingCoordinator <= 5) {
          console.log(`\n⚠️  Transaction without Coordinator at slot ${txResponse.slot}:`);
          console.log(`   Account keys (${accountKeys.length} total):`, accountKeys.slice(0, 5));
        }
      }

      // Show progress every 500 transactions
      if (totalChecked % 500 === 0) {
        console.log(`Checked ${totalChecked} transactions...`);
      }

    } catch (error) {
      parseErrors++;
    }
  }

  console.log("\n" + "=".repeat(80));
  console.log("VERIFICATION RESULTS");
  console.log("=".repeat(80));
  console.log(`Total transactions checked: ${totalChecked}`);
  console.log(`Contains Coordinator program: ${containsCoordinator} (${((containsCoordinator/totalChecked)*100).toFixed(2)}%)`);
  console.log(`Missing Coordinator program: ${missingCoordinator}`);
  console.log(`Parse errors: ${parseErrors}`);
  console.log("=".repeat(80));

  if (missingCoordinator === 0) {
    console.log("\n✅ ALL transactions contain the Coordinator program address!");
  } else {
    console.log(`\n⚠️  ${missingCoordinator} transactions do NOT contain the Coordinator program address.`);
  }
}

try {
  main();
} catch (error) {
  console.error("Fatal error:", error);
  process.exit(1);
}
