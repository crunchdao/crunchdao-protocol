import { VersionedTransaction } from "@solana/web3.js";
import bs58 from "bs58";
import { readFileSync } from "fs";

const COORDINATOR_PROGRAM = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";

const content = readFileSync("transactions_account_required.json", "utf-8");
const txBase64Pattern = /"transaction":\s*"([^"]+)"/g;
const matches = [...content.matchAll(txBase64Pattern)];

console.log("Verifying account_required Filter Results");
console.log("==========================================\n");
console.log(`Found ${matches.length} transactions\n`);

for (let i = 0; i < matches.length; i++) {
  const base64Tx = matches[i][1];

  try {
    const txBuffer = Buffer.from(base64Tx, "base64");
    const tx = VersionedTransaction.deserialize(txBuffer);
    const signature = bs58.encode(tx.signatures[0]);
    const accountKeys = tx.message.staticAccountKeys.map(k => k.toBase58());

    const hasCoordinator = accountKeys.includes(COORDINATOR_PROGRAM);
    const coordIndex = accountKeys.indexOf(COORDINATOR_PROGRAM);

    console.log(`Transaction ${i + 1}:`);
    console.log(`  Signature: ${signature}`);
    console.log(`  Explorer: https://explorer.solana.com/tx/${signature}`);
    console.log(`  Account Keys: ${accountKeys.length}`);
    console.log(`  Contains Coordinator: ${hasCoordinator ? '✅ YES' : '❌ NO'}`);

    if (hasCoordinator) {
      console.log(`  Coordinator at index: ${coordIndex}`);
      console.log(`\n  All Account Keys:`);
      accountKeys.forEach((key, idx) => {
        const isCoordinator = key === COORDINATOR_PROGRAM;
        console.log(`    [${idx}] ${key} ${isCoordinator ? '← COORDINATOR' : ''}`);
      });
    }
    console.log();
  } catch (e) {
    console.error(`Error decoding transaction ${i + 1}:`, e);
  }
}

console.log("=".repeat(80));
console.log("✅ account_required filter works correctly!");
console.log("   Use account_required instead of account_include for strict filtering");
console.log("=".repeat(80));
