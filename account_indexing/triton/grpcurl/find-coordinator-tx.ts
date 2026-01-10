import { VersionedTransaction } from "@solana/web3.js";
import bs58 from "bs58";
import { readFileSync } from "fs";

const COORDINATOR_PROGRAM = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";

const content = readFileSync("transactions_slot_391516702.json", "utf-8");
const txBase64Pattern = /"transaction":\s*"([^"]+)"/g;
const matches = [...content.matchAll(txBase64Pattern)];

console.log("Searching for transactions with Coordinator program...\n");

for (let i = 0; i < matches.length; i++) {
  const base64Tx = matches[i][1];

  try {
    const txBuffer = Buffer.from(base64Tx, "base64");
    const tx = VersionedTransaction.deserialize(txBuffer);
    const signature = bs58.encode(tx.signatures[0]);
    const accountKeys = tx.message.staticAccountKeys.map(k => k.toBase58());

    if (accountKeys.includes(COORDINATOR_PROGRAM)) {
      console.log("🎯 FOUND TRANSACTION WITH COORDINATOR PROGRAM!\n");
      console.log("=".repeat(80));
      console.log(`Position: Transaction #${i + 1} of ${matches.length}`);
      console.log(`Signature: ${signature}`);
      console.log(`Explorer: https://explorer.solana.com/tx/${signature}`);
      console.log(`Total Account Keys: ${accountKeys.length}`);
      console.log(`Coordinator Index: ${accountKeys.indexOf(COORDINATOR_PROGRAM)}`);
      console.log("\nAll Account Keys:");
      accountKeys.forEach((key, idx) => {
        const isCoordinator = key === COORDINATOR_PROGRAM;
        console.log(`  [${idx}] ${key} ${isCoordinator ? '← COORDINATOR' : ''}`);
      });
      console.log("=".repeat(80) + "\n");
    }
  } catch (e) {
    // Skip failed decodes
  }
}

console.log("Search complete.");
