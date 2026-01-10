import { Connection, PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import { decodeCoordinatorInstruction, formatDecodedInstruction } from "./decoder";

// The transaction we want to fetch
const TRANSACTION_SIGNATURE =
  "4z246pQnhwEUCr4yeeD25mpCQL9dFF9yEkMGwiedSw2NthKWQDFJzhszKdCsQwcnxgbMygAyJiW63kw2RcsNyVEW";

async function main() {
  // Connect to Solana mainnet
  const connection = new Connection("https://api.mainnet-beta.solana.com", "confirmed");

  console.log(`Fetching transaction: ${TRANSACTION_SIGNATURE}\n`);

  try {
    // Fetch the transaction with max detail
    const txInfo = await connection.getTransaction(TRANSACTION_SIGNATURE, {
      maxSupportedTransactionVersion: 0,
      commitment: "confirmed",
    });

    if (!txInfo) {
      console.error("❌ Transaction not found!");
      process.exit(1);
    }

    console.log("=".repeat(80));
    console.log("TRANSACTION DETAILS");
    console.log("=".repeat(80));
    console.log(`Signature: ${TRANSACTION_SIGNATURE}`);
    console.log(`Slot: ${txInfo.slot}`);
    console.log(`Block Time: ${new Date((txInfo.blockTime || 0) * 1000).toISOString()}`);
    console.log(`Fee: ${txInfo.meta?.fee} lamports`);
    console.log(`Compute Units: ${txInfo.meta?.computeUnitsConsumed}`);
    console.log(`Status: ${txInfo.meta?.err ? "FAILED" : "SUCCESS"}`);

    // Extract account keys
    const accountKeys = txInfo.transaction.message.getAccountKeys();
    console.log(`\nACCOUNT KEYS (${accountKeys.length} total):`);
    console.log("=".repeat(80));

    const addresses: string[] = [];
    for (let i = 0; i < accountKeys.length; i++) {
      const key = accountKeys.get(i);
      if (key) {
        addresses.push(key.toBase58());
        console.log(`[${i}] ${key.toBase58()}`);
      }
    }

    // Show balance changes
    console.log(`\nBALANCE CHANGES:`);
    console.log("=".repeat(80));

    if (txInfo.meta?.preBalances && txInfo.meta?.postBalances) {
      for (let i = 0; i < addresses.length; i++) {
        const preBal = txInfo.meta.preBalances[i];
        const postBal = txInfo.meta.postBalances[i];
        const change = postBal - preBal;

        if (change !== 0) {
          const changeStr = change > 0 ? `+${change}` : `${change}`;
          console.log(
            `[${i}] ${addresses[i]}:\n    ${preBal.toLocaleString()} → ${postBal.toLocaleString()} lamports (${changeStr})`
          );
        }
      }
    }

    // Show instructions
    const instructions = txInfo.transaction.message.compiledInstructions;
    console.log(`\nINSTRUCTIONS (${instructions.length} total):`);
    console.log("=".repeat(80));

    for (let i = 0; i < instructions.length; i++) {
      const instruction = instructions[i];
      const programId = accountKeys.get(instruction.programIdIndex);

      console.log(`\nInstruction ${i + 1}:`);
      console.log(`Program: ${programId?.toBase58()}`);
      console.log(`Accounts involved: ${instruction.accountKeyIndexes.length}`);

      // Show which accounts this instruction uses
      instruction.accountKeyIndexes.forEach((keyIndex: number, idx: number) => {
        const key = accountKeys.get(keyIndex);
        console.log(`  [${idx}] ${key?.toBase58()}`);
      });

      // Try to decode if it's a coordinator instruction
      const instructionData = Buffer.from(instruction.data);
      const decoded = decodeCoordinatorInstruction(instructionData);

      if (decoded) {
        console.log(formatDecodedInstruction(decoded));
      } else {
        console.log(`  Data: ${instructionData.toString("hex").substring(0, 64)}...`);
      }
    }

    // Show log messages
    if (txInfo.meta?.logMessages) {
      console.log(`\nLOG MESSAGES:`);
      console.log("=".repeat(80));
      txInfo.meta.logMessages.forEach((msg) => {
        console.log(msg);
      });
    }

    // Identify which accounts were modified (written to)
    console.log(`\nACCOUNTS MODIFIED:`);
    console.log("=".repeat(80));

    // In Solana, accounts that have balance changes or are writable are considered modified
    const writableIndexes: number[] = [];

    // Get writable account indexes from the message header
    const numRequiredSignatures = txInfo.transaction.message.header.numRequiredSignatures;
    const numReadonlySignedAccounts = txInfo.transaction.message.header.numReadonlySignedAccounts;
    const numReadonlyUnsignedAccounts =
      txInfo.transaction.message.header.numReadonlyUnsignedAccounts;

    // Writable signed accounts: 0 to (numRequiredSignatures - numReadonlySignedAccounts)
    for (let i = 0; i < numRequiredSignatures - numReadonlySignedAccounts; i++) {
      writableIndexes.push(i);
    }

    // Writable unsigned accounts: from numRequiredSignatures to (totalKeys - numReadonlyUnsignedAccounts)
    const totalKeys = accountKeys.length;
    for (
      let i = numRequiredSignatures;
      i < totalKeys - numReadonlyUnsignedAccounts;
      i++
    ) {
      writableIndexes.push(i);
    }

    console.log(`Found ${writableIndexes.length} writable (potentially modified) accounts:\n`);

    writableIndexes.forEach((idx) => {
      const key = accountKeys.get(idx);
      const preBal = txInfo.meta?.preBalances?.[idx] || 0;
      const postBal = txInfo.meta?.postBalances?.[idx] || 0;
      const changed = preBal !== postBal;

      console.log(
        `[${idx}] ${key?.toBase58()} ${changed ? "✓ BALANCE CHANGED" : "(writable)"}`
      );
    });

    console.log("\n" + "=".repeat(80));
    console.log("✅ Transaction fetch complete!");
    console.log("=".repeat(80));
  } catch (error) {
    console.error("\n❌ Error fetching transaction:", error);
    process.exit(1);
  }
}

main();
