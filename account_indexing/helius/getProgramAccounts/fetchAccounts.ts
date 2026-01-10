import * as dotenv from 'dotenv';
import * as path from 'path';
import { PublicKey } from '@solana/web3.js';

// Load .env from parent directory
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const HELIUS_API_KEY = process.env.HELIUS_API_KEY;
const COORDINATOR_PROGRAM_ID = process.env.COORDINATOR_PROGRAM_ID || "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";
const SOLANA_CLUSTER = process.env.SOLANA_CLUSTER || "mainnet";

if (!HELIUS_API_KEY) {
  console.error("❌ HELIUS_API_KEY not found in .env file");
  console.error("Please copy .env.example to .env and add your Helius API key");
  process.exit(1);
}

// Construct Helius RPC endpoint
const HELIUS_ENDPOINT = `https://${SOLANA_CLUSTER}.helius-rpc.com/?api-key=${HELIUS_API_KEY}`;

interface HeliusAccountInfo {
  lamports: number;
  owner: string;
  data: [string, string]; // [data, encoding]
  executable: boolean;
  rentEpoch: number;
  space: number;
}

interface HeliusProgramAccount {
  pubkey: string;
  account: HeliusAccountInfo;
}

interface HeliusResponse {
  jsonrpc: string;
  id: string;
  result: HeliusProgramAccount[];
}

/**
 * Fetch all accounts owned by a program using Helius getProgramAccounts
 */
async function getProgramAccounts(
  programId: string,
  options?: {
    encoding?: 'base58' | 'base64' | 'jsonParsed';
    changedSinceSlot?: number;
  }
): Promise<HeliusProgramAccount[]> {
  const encoding = options?.encoding || 'base64';

  const requestBody = {
    jsonrpc: "2.0",
    id: "1",
    method: "getProgramAccounts",
    params: [
      programId,
      {
        encoding,
        ...(options?.changedSinceSlot && { changedSinceSlot: options.changedSinceSlot })
      }
    ]
  };

  console.log("Making request to Helius...");
  console.log(`Endpoint: ${HELIUS_ENDPOINT.split('?')[0]}`);
  console.log(`Program: ${programId}`);
  console.log(`Encoding: ${encoding}`);
  if (options?.changedSinceSlot) {
    console.log(`Changed since slot: ${options.changedSinceSlot}`);
  }
  console.log();

  const response = await fetch(HELIUS_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }

  const data = await response.json() as HeliusResponse;

  if (!data.result) {
    throw new Error(`No result in response: ${JSON.stringify(data)}`);
  }

  return data.result;
}

/**
 * Categorize accounts by size (rough estimation of account type)
 */
function categorizeAccountsBySize(accounts: HeliusProgramAccount[]): {
  [size: number]: HeliusProgramAccount[];
} {
  const categorized: { [size: number]: HeliusProgramAccount[] } = {};

  for (const account of accounts) {
    const size = account.account.space;
    if (!categorized[size]) {
      categorized[size] = [];
    }
    categorized[size].push(account);
  }

  return categorized;
}

/**
 * Main function
 */
async function main() {
  console.log("=".repeat(80));
  console.log("Helius getProgramAccounts - Coordinator Program");
  console.log("=".repeat(80));
  console.log();

  try {
    // Validate program ID
    try {
      new PublicKey(COORDINATOR_PROGRAM_ID);
    } catch {
      console.error(`❌ Invalid program ID: ${COORDINATOR_PROGRAM_ID}`);
      process.exit(1);
    }

    // Fetch all accounts
    const startTime = Date.now();
    const accounts = await getProgramAccounts(COORDINATOR_PROGRAM_ID, {
      encoding: 'base64',
    });
    const duration = Date.now() - startTime;

    console.log("✅ Successfully fetched accounts");
    console.log(`Duration: ${duration}ms`);
    console.log();

    // Display summary
    console.log("=".repeat(80));
    console.log("Summary");
    console.log("=".repeat(80));
    console.log(`Total accounts: ${accounts.length}`);
    console.log();

    // Categorize by size
    const categorized = categorizeAccountsBySize(accounts);
    const sizes = Object.keys(categorized).map(Number).sort((a, b) => a - b);

    console.log("Accounts by size:");
    console.log("-".repeat(80));
    for (const size of sizes) {
      const count = categorized[size].length;
      console.log(`  ${size.toString().padStart(6)} bytes: ${count.toString().padStart(4)} accounts`);
    }
    console.log();

    // Display all accounts
    if (accounts.length > 0) {
      console.log("All accounts:");
      console.log("-".repeat(80));

      for (let i = 0; i < accounts.length; i++) {
        const account = accounts[i];
        console.log(`\nAccount ${i + 1} of ${accounts.length}:`);
        console.log(`  Address: ${account.pubkey}`);
        console.log(`  Owner: ${account.account.owner}`);
        console.log(`  Lamports: ${account.account.lamports}`);
        console.log(`  Size: ${account.account.space} bytes`);
        console.log(`  Executable: ${account.account.executable}`);
        console.log(`  Rent Epoch: ${account.account.rentEpoch}`);
        console.log(`  Data (first 100 chars): ${account.account.data[0].substring(0, 100)}...`);
        console.log(`  Data length: ${account.account.data[0].length} chars`);
      }
    }

    console.log();
    console.log("=".repeat(80));
    console.log("✅ Done!");
    console.log("=".repeat(80));

    // Return accounts for programmatic use
    return accounts;

  } catch (error) {
    console.error("❌ Error fetching accounts:", error);
    if (error instanceof Error) {
      console.error("Message:", error.message);
    }
    process.exit(1);
  }
}

// Run if executed directly
if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error("Fatal error:", error);
      process.exit(1);
    });
}

export { getProgramAccounts, categorizeAccountsBySize };
