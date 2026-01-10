import { Connection, PublicKey } from "@solana/web3.js";
import * as anchor from "@coral-xyz/anchor";

const COORDINATOR_PROGRAM = new PublicKey("CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN");

// Use an archive node for historical data
const connection = new Connection(
  "https://api.mainnet-beta.solana.com",
  "confirmed"
);

interface CoordinatorAccount {
  address: string;
  owner: string;
  lamports: number;
  data: Buffer;
  executable: boolean;
  rentEpoch: number;
  slot?: number;
}

/**
 * Fetch ALL accounts owned by the Coordinator program
 * This is the most efficient way to backfill current state
 */
async function getAllCoordinatorAccounts(): Promise<CoordinatorAccount[]> {
  console.log("Fetching all accounts owned by Coordinator program...");
  console.log(`Program: ${COORDINATOR_PROGRAM.toBase58()}\n`);

  const accounts = await connection.getProgramAccounts(COORDINATOR_PROGRAM, {
    // Optional filters to reduce data:
    // filters: [
    //   { dataSize: 234 }, // Filter by specific account size
    // ],
    encoding: 'base64',
    commitment: 'confirmed',
  });

  console.log(`Found ${accounts.length} accounts\n`);

  return accounts.map((acc) => ({
    address: acc.pubkey.toBase58(),
    owner: acc.account.owner.toBase58(),
    lamports: acc.account.lamports,
    data: acc.account.data as Buffer,
    executable: acc.account.executable,
    rentEpoch: acc.account.rentEpoch,
  }));
}

/**
 * Decode account data based on discriminator
 * This matches your Coordinator program structure
 */
function decodeCoordinatorAccount(data: Buffer): {
  type: string;
  decoded: any;
} | null {
  if (data.length < 8) {
    return null;
  }

  // First 8 bytes are the discriminator
  const discriminator = data.slice(0, 8);

  try {
    // Load your IDL here to decode accounts
    // const idl = require("../../target/idl/coordinator.json");
    // const coder = new anchor.BorshAccountsCoder(idl);

    // For now, just identify by discriminator
    const discHex = discriminator.toString('hex');

    // You'll need to add proper decoding based on your IDL
    // Example discriminators (these are placeholders):
    // Coordinator: sha256("account:Coordinator")[0:8]
    // Crunch: sha256("account:Crunch")[0:8]
    // Model: sha256("account:Model")[0:8]
    // Cruncher: sha256("account:Cruncher")[0:8]

    return {
      type: 'Unknown',
      decoded: {
        discriminator: discHex,
        dataLength: data.length,
        // Add proper decoding here
      },
    };
  } catch (error) {
    console.error("Failed to decode account:", error);
    return null;
  }
}

/**
 * Main backfill function
 */
async function backfillAccounts() {
  console.log("=".repeat(80));
  console.log("Coordinator Program Account Backfill");
  console.log("=".repeat(80) + "\n");

  // Step 1: Fetch all accounts
  const accounts = await getAllCoordinatorAccounts();

  // Step 2: Decode and categorize
  const categorized = {
    coordinator: [],
    crunch: [],
    model: [],
    cruncher: [],
    checkpoint: [],
    unknown: [],
  };

  for (const account of accounts) {
    const decoded = decodeCoordinatorAccount(account.data);

    console.log(`Account: ${account.address}`);
    console.log(`  Type: ${decoded?.type || 'Unknown'}`);
    console.log(`  Size: ${account.data.length} bytes`);
    console.log(`  Lamports: ${account.lamports}`);
    console.log();

    // Categorize and store in database
    // await db.accounts.upsert({
    //   address: account.address,
    //   owner: account.owner,
    //   lamports: account.lamports,
    //   data: account.data,
    //   accountType: decoded?.type,
    //   decodedData: decoded?.decoded,
    //   lastUpdated: new Date(),
    // });
  }

  console.log("\n" + "=".repeat(80));
  console.log("Backfill Summary");
  console.log("=".repeat(80));
  console.log(`Total accounts: ${accounts.length}`);
  console.log("=".repeat(80));
}

// Run if executed directly
if (require.main === module) {
  backfillAccounts()
    .then(() => {
      console.log("\n✅ Backfill completed successfully");
      process.exit(0);
    })
    .catch((error) => {
      console.error("❌ Backfill failed:", error);
      process.exit(1);
    });
}

export { getAllCoordinatorAccounts, decodeCoordinatorAccount, backfillAccounts };
