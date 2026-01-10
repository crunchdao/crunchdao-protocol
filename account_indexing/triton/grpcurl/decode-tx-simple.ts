import { VersionedTransaction } from "@solana/web3.js";
import bs58 from "bs58";
import { readFileSync } from "fs";

const COORDINATOR_PROGRAM = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";

// Read first few base64 transactions from file
const content = readFileSync("transactions_slot_391516702.json", "utf-8");

// Extract all base64 transaction strings
const txBase64Pattern = /"transaction":\s*"([^"]+)"/g;
const matches = [...content.matchAll(txBase64Pattern)];

console.log(`Found ${matches.length} transactions in file\n`);

// Decode first 10 and show details
const samplesToShow = Math.min(10, matches.length);

for (let i = 0; i < samplesToShow; i++) {
  const base64Tx = matches[i][1];

  try {
    const txBuffer = Buffer.from(base64Tx, "base64");
    const tx = VersionedTransaction.deserialize(txBuffer);
    const signature = bs58.encode(tx.signatures[0]);
    const accountKeys = tx.message.staticAccountKeys.map(k => k.toBase58());

    const hasCoordinator = accountKeys.includes(COORDINATOR_PROGRAM);

    console.log(`Transaction ${i + 1}:`);
    console.log(`  Signature: ${signature}`);
    console.log(`  Explorer: https://explorer.solana.com/tx/${signature}`);
    console.log(`  Account Keys: ${accountKeys.length}`);
    console.log(`  Contains Coordinator: ${hasCoordinator ? '✅ YES' : '❌ NO'}`);

    if (hasCoordinator) {
      const coordIndex = accountKeys.indexOf(COORDINATOR_PROGRAM);
      console.log(`  Coordinator at index: ${coordIndex}`);
    }
    console.log();
  } catch (e) {
    console.error(`Error decoding transaction ${i + 1}:`, e);
  }
}

console.log("\n" + "=".repeat(80));
console.log("VERIFICATION SUMMARY");
console.log("=".repeat(80));

let totalChecked = 0;
let withCoordinator = 0;
let withoutCoordinator = 0;

// Check all transactions
for (const match of matches) {
  const base64Tx = match[1];

  try {
    const txBuffer = Buffer.from(base64Tx, "base64");
    const tx = VersionedTransaction.deserialize(txBuffer);
    const accountKeys = tx.message.staticAccountKeys.map(k => k.toBase58());

    totalChecked++;

    if (accountKeys.includes(COORDINATOR_PROGRAM)) {
      withCoordinator++;
    } else {
      withoutCoordinator++;
    }
  } catch (e) {
    // Skip failed decodes
  }
}

console.log(`Total transactions checked: ${totalChecked}`);
console.log(`With Coordinator program: ${withCoordinator} (${((withCoordinator/totalChecked)*100).toFixed(2)}%)`);
console.log(`Without Coordinator program: ${withoutCoordinator}`);

if (withoutCoordinator === 0) {
  console.log("\n✅ ALL transactions contain the Coordinator program address!");
} else {
  console.log(`\n⚠️  ${withoutCoordinator} transactions do NOT contain the Coordinator program.`);
}
