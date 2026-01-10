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

interface HeliusV2Response {
  jsonrpc: string;
  id: string;
  result: {
    accounts: HeliusProgramAccount[];
    paginationKey: string | null;
    totalResults: number;
  };
}

/**
 * Fetch accounts with pagination using getProgramAccountsV2
 */
async function getProgramAccountsV2Page(
  programId: string,
  options: {
    encoding?: 'base58' | 'base64' | 'jsonParsed';
    limit?: number;
    paginationKey?: string | null;
    changedSinceSlot?: number;
  } = {}
): Promise<{
  accounts: HeliusProgramAccount[];
  paginationKey: string | null;
  totalResults: number;
}> {
  const encoding = options.encoding || 'base64';
  const limit = options.limit || 10000; // Max 10,000 per request

  const params: any = {
    encoding,
    limit,
  };

  if (options.paginationKey) {
    params.paginationKey = options.paginationKey;
  }

  if (options.changedSinceSlot) {
    params.changedSinceSlot = options.changedSinceSlot;
  }

  const requestBody = {
    jsonrpc: "2.0",
    id: "1",
    method: "getProgramAccountsV2",
    params: [programId, params]
  };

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

  const data = await response.json() as HeliusV2Response;

  if (!data.result) {
    throw new Error(`No result in response: ${JSON.stringify(data)}`);
  }

  return {
    accounts: data.result.accounts,
    paginationKey: data.result.paginationKey,
    totalResults: data.result.totalResults,
  };
}

/**
 * Fetch ALL accounts with automatic pagination
 */
async function getAllProgramAccounts(
  programId: string,
  options: {
    encoding?: 'base58' | 'base64' | 'jsonParsed';
    changedSinceSlot?: number;
    onProgress?: (fetched: number, total: number) => void;
  } = {}
): Promise<HeliusProgramAccount[]> {
  const allAccounts: HeliusProgramAccount[] = [];
  let paginationKey: string | null = null;
  let page = 0;

  console.log("Fetching accounts with pagination...");
  console.log(`Program: ${programId}`);
  console.log(`Encoding: ${options.encoding || 'base64'}`);
  if (options.changedSinceSlot) {
    console.log(`Changed since slot: ${options.changedSinceSlot}`);
  }
  console.log();

  do {
    page++;
    console.log(`Fetching page ${page}...`);

    const result = await getProgramAccountsV2Page(programId, {
      encoding: options.encoding,
      paginationKey,
      changedSinceSlot: options.changedSinceSlot,
      limit: 10000,
    });

    allAccounts.push(...result.accounts);
    paginationKey = result.paginationKey;

    console.log(`  Got ${result.accounts.length} accounts (Total so far: ${allAccounts.length}/${result.totalResults})`);

    if (options.onProgress) {
      options.onProgress(allAccounts.length, result.totalResults);
    }

    // Continue while we have a pagination key
  } while (paginationKey !== null);

  console.log(`\n✅ Fetched all ${allAccounts.length} accounts in ${page} page(s)`);
  return allAccounts;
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
  console.log("Helius getProgramAccountsV2 (Paginated) - Coordinator Program");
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

    // Fetch all accounts with pagination
    const startTime = Date.now();
    const accounts = await getAllProgramAccounts(COORDINATOR_PROGRAM_ID, {
      encoding: 'base64',
      onProgress: (fetched, total) => {
        const percent = ((fetched / total) * 100).toFixed(1);
        console.log(`  Progress: ${percent}%`);
      }
    });
    const duration = Date.now() - startTime;

    console.log();
    console.log(`Duration: ${duration}ms (${(duration / 1000).toFixed(2)}s)`);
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

export { getProgramAccountsV2Page, getAllProgramAccounts, categorizeAccountsBySize };
