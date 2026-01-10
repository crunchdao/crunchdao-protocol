import { streamTransactions, getVersion } from './old-faithful-client';
import { VersionedTransaction } from '@solana/web3.js';
import bs58 from 'bs58';

const COORDINATOR_PROGRAM = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";
const TARGET_SLOT = 391516702;

async function main() {
  console.log("Old Faithful Node.js Client Example");
  console.log("====================================\n");

  // Get version
  try {
    const version = await getVersion();
    console.log("✅ Connected to Old Faithful version:", version.version);
    console.log();
  } catch (error: any) {
    console.error("❌ Failed to connect:", error.message);
    process.exit(1);
  }

  // Stream transactions
  console.log("Fetching Coordinator transactions...");
  console.log(`Slot range: ${TARGET_SLOT - 5} to ${TARGET_SLOT + 5}`);
  console.log(`Filter: account_required = [${COORDINATOR_PROGRAM}]`);
  console.log();

  let count = 0;

  streamTransactions(
    {
      start_slot: TARGET_SLOT - 5,
      end_slot: TARGET_SLOT + 5,
      filter: {
        account_required: [COORDINATOR_PROGRAM],
      },
    },
    (data) => {
      count++;
      console.log("=".repeat(80));
      console.log(`Transaction ${count}`);
      console.log("=".repeat(80));

      if (data.transaction?.transaction) {
        try {
          // Decode the transaction
          const txBuffer = Buffer.from(data.transaction.transaction, 'base64');
          const tx = VersionedTransaction.deserialize(txBuffer);
          const signature = bs58.encode(tx.signatures[0]);
          const accountKeys = tx.message.staticAccountKeys.map(k => k.toBase58());

          console.log(`Slot: ${data.slot}`);
          console.log(`Block Time: ${data.blockTime || 'N/A'}`);
          console.log(`Index in Block: ${data.index}`);
          console.log(`\nSignature:`);
          console.log(`  ${signature}`);
          console.log(`\nExplorer:`);
          console.log(`  https://explorer.solana.com/tx/${signature}`);
          console.log(`\nAccount Keys (${accountKeys.length} total):`);

          accountKeys.forEach((key, idx) => {
            const isCoordinator = key === COORDINATOR_PROGRAM;
            const label = isCoordinator ? ' ← COORDINATOR PROGRAM' : '';
            console.log(`  [${idx}] ${key}${label}`);
          });

          // Verify coordinator is present
          const hasCoordinator = accountKeys.includes(COORDINATOR_PROGRAM);
          console.log(`\n✅ Contains Coordinator Program: ${hasCoordinator ? 'YES' : 'NO'}`);

        } catch (error: any) {
          console.error("Failed to decode transaction:", error.message);
        }
      } else {
        console.log("No transaction data received");
      }
      console.log();
    },
    () => {
      console.log("=".repeat(80));
      console.log(`Stream completed. Total transactions: ${count}`);
      console.log("=".repeat(80));
      console.log();
      console.log("✅ Node.js client successfully works with Old Faithful gRPC API!");
      process.exit(0);
    },
    (error) => {
      console.error("❌ Stream error:", error.message);
      process.exit(1);
    }
  );
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
