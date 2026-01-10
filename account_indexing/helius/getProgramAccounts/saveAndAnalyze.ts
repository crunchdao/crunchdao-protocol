import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { getProgramAccounts } from './fetchAccounts';
import * as anchor from '@coral-xyz/anchor';

// Load .env from parent directory
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const COORDINATOR_PROGRAM_ID = process.env.COORDINATOR_PROGRAM_ID || "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";

// Check for --decode flag
const DECODE_ACCOUNTS = process.argv.includes('--decode') || process.argv.includes('-d');

interface AccountSummary {
  address: string;
  owner: string;
  lamports: number;
  size: number;
  dataLength: number;
  discriminator: string;
  rentEpoch: number;
  accountType?: string;
  decoded?: any;
}

/**
 * Load Coordinator IDL and create coder
 */
function loadIDLCoder(): {
  coder: anchor.BorshAccountsCoder;
  accountTypes: string[];
} | null {
  try {
    // Try multiple possible IDL locations
    const idlPaths = [
      path.join(__dirname, '..', '..', '..', 'target', 'idl', 'coordinator.json'),
      path.join(__dirname, '..', '..', '..', 'packages', 'programs', 'src', 'coordinator.json'),
    ];

    for (const idlPath of idlPaths) {
      if (fs.existsSync(idlPath)) {
        const idl = JSON.parse(fs.readFileSync(idlPath, 'utf-8'));
        console.log(`✅ Loaded IDL from: ${idlPath}`);
        const coder = new anchor.BorshAccountsCoder(idl);
        const accountTypes = getAccountTypes(idl);
        console.log(`   Found ${accountTypes.length} account types: ${accountTypes.join(', ')}`);
        return { coder, accountTypes };
      }
    }

    console.warn('⚠️  Could not find Coordinator IDL file');
    return null;
  } catch (error) {
    console.error('❌ Error loading IDL:', error);
    return null;
  }
}

/**
 * Get account type names from IDL
 */
function getAccountTypes(idl: any): string[] {
  if (!idl.accounts || !Array.isArray(idl.accounts)) {
    return [];
  }
  return idl.accounts.map((acc: any) => acc.name);
}

/**
 * Decode account data using Anchor coder
 * Tries each account type until one succeeds
 */
function decodeAccount(
  coder: anchor.BorshAccountsCoder,
  dataBase64: string,
  accountTypes: string[]
): {
  accountType: string;
  decoded: any;
} | null {
  try {
    const buffer = Buffer.from(dataBase64, 'base64');

    // Try each account type
    for (const accountType of accountTypes) {
      try {
        const decoded = coder.decode(accountType, buffer);
        if (decoded) {
          return {
            accountType,
            decoded,
          };
        }
      } catch {
        // This account type didn't match, try next
        continue;
      }
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Get discriminator from account data (first 8 bytes)
 */
function getDiscriminator(dataBase64: string): string {
  try {
    const buffer = Buffer.from(dataBase64, 'base64');
    if (buffer.length < 8) {
      return 'INVALID';
    }
    // Return first 8 bytes as hex
    return buffer.slice(0, 8).toString('hex');
  } catch {
    return 'ERROR';
  }
}

/**
 * Identify account type based on discriminator
 * These are the anchor account discriminators (sha256 hash of "account:TypeName")[0:8]
 */
function identifyAccountType(discriminator: string): string {
  // Known discriminators for Coordinator program accounts
  // You'll need to replace these with actual discriminators from your program
  const knownTypes: { [key: string]: string } = {
    // Add actual discriminators here after inspection
    // Example:
    // 'c34f0a34a7f0d0f3': 'Coordinator',
    // 'a1b2c3d4e5f60708': 'Crunch',
    // etc.
  };

  return knownTypes[discriminator] || 'Unknown';
}

async function main() {
  console.log("=".repeat(80));
  console.log("Fetch, Save, and Analyze Coordinator Accounts");
  console.log("=".repeat(80));
  console.log();

  if (DECODE_ACCOUNTS) {
    console.log("🔓 Decoding enabled (--decode flag detected)");
  } else {
    console.log("🔒 Decoding disabled (use --decode flag to enable)");
  }
  console.log();

  // Load IDL coder if decoding is enabled
  let coder: anchor.BorshAccountsCoder | null = null;
  let accountTypes: string[] = [];
  if (DECODE_ACCOUNTS) {
    console.log("Loading Coordinator IDL...");
    const idlData = loadIDLCoder();
    if (!idlData) {
      console.error("❌ Cannot decode without IDL. Continuing without decoding...");
    } else {
      coder = idlData.coder;
      accountTypes = idlData.accountTypes;
    }
    console.log();
  }

  // Fetch all accounts
  console.log("Fetching accounts...");
  const fetchStart = Date.now();
  const accounts = await getProgramAccounts(COORDINATOR_PROGRAM_ID, {
    encoding: 'base64',
  });
  const fetchDuration = Date.now() - fetchStart;

  console.log(`✅ Fetched ${accounts.length} accounts in ${fetchDuration}ms (${(fetchDuration / 1000).toFixed(2)}s)\n`);

  // Create summaries and decode if requested
  console.log("Processing accounts...");
  const decodeStart = Date.now();

  let decodedCount = 0;
  let decodeErrors = 0;

  const summaries: AccountSummary[] = accounts.map((account, index) => {
    const discriminator = getDiscriminator(account.account.data[0]);
    const summary: AccountSummary = {
      address: account.pubkey,
      owner: account.account.owner,
      lamports: account.account.lamports,
      size: account.account.space,
      dataLength: account.account.data[0].length,
      discriminator,
      rentEpoch: account.account.rentEpoch,
    };

    // Decode if enabled
    if (DECODE_ACCOUNTS && coder && accountTypes.length > 0) {
      const decoded = decodeAccount(coder, account.account.data[0], accountTypes);
      if (decoded) {
        summary.accountType = decoded.accountType;
        summary.decoded = decoded.decoded;
        decodedCount++;
      } else {
        decodeErrors++;
      }
    }

    // Progress indicator
    if (DECODE_ACCOUNTS && (index + 1) % 100 === 0) {
      process.stdout.write(`\r  Processed ${index + 1}/${accounts.length} accounts...`);
    }

    return summary;
  });

  if (DECODE_ACCOUNTS) {
    process.stdout.write('\r' + ' '.repeat(60) + '\r'); // Clear progress line
  }

  const decodeDuration = Date.now() - decodeStart;

  if (DECODE_ACCOUNTS) {
    console.log(`✅ Processed ${accounts.length} accounts in ${decodeDuration}ms (${(decodeDuration / 1000).toFixed(2)}s)`);
    console.log(`   Decoded: ${decodedCount} | Failed: ${decodeErrors}`);
  } else {
    console.log(`✅ Processed ${accounts.length} accounts in ${decodeDuration}ms (${(decodeDuration / 1000).toFixed(2)}s)`);
  }
  console.log();

  // Save full accounts to JSON
  const accountsFile = path.join(__dirname, 'accounts_full.json');
  fs.writeFileSync(accountsFile, JSON.stringify(accounts, null, 2));
  console.log(`💾 Saved full accounts to: ${accountsFile}`);

  // Save summaries to JSON
  const summariesFile = path.join(__dirname, 'accounts_summary.json');
  fs.writeFileSync(summariesFile, JSON.stringify(summaries, null, 2));
  console.log(`💾 Saved summaries to: ${summariesFile}`);

  // Analysis
  console.log();
  console.log("=".repeat(80));
  console.log("Analysis");
  console.log("=".repeat(80));
  console.log();

  // Group by size
  const bySize: { [size: number]: number } = {};
  for (const summary of summaries) {
    bySize[summary.size] = (bySize[summary.size] || 0) + 1;
  }

  console.log("Accounts by size:");
  console.log("-".repeat(80));
  const sizes = Object.keys(bySize).map(Number).sort((a, b) => a - b);
  for (const size of sizes) {
    console.log(`  ${size.toString().padStart(6)} bytes: ${bySize[size].toString().padStart(5)} accounts`);
  }
  console.log();

  // Group by discriminator
  const byDiscriminator: { [disc: string]: number } = {};
  for (const summary of summaries) {
    byDiscriminator[summary.discriminator] = (byDiscriminator[summary.discriminator] || 0) + 1;
  }

  console.log("Accounts by discriminator (first 8 bytes):");
  console.log("-".repeat(80));
  const discriminators = Object.keys(byDiscriminator).sort();
  for (const disc of discriminators) {
    const type = identifyAccountType(disc);
    const count = byDiscriminator[disc];
    console.log(`  ${disc}: ${count.toString().padStart(5)} accounts (Type: ${type})`);
  }
  console.log();

  // Group by decoded account type if decoding was enabled
  if (DECODE_ACCOUNTS && decodedCount > 0) {
    const byAccountType: { [type: string]: number } = {};
    for (const summary of summaries) {
      if (summary.accountType) {
        byAccountType[summary.accountType] = (byAccountType[summary.accountType] || 0) + 1;
      }
    }

    console.log("Accounts by decoded type:");
    console.log("-".repeat(80));
    const types = Object.keys(byAccountType).sort();
    for (const type of types) {
      const count = byAccountType[type];
      console.log(`  ${type}: ${count.toString().padStart(5)} accounts`);
    }
    console.log();
  }

  // Show sample of each discriminator
  console.log("Sample account for each discriminator:");
  console.log("-".repeat(80));
  const seenDiscriminators = new Set<string>();
  for (const summary of summaries) {
    if (!seenDiscriminators.has(summary.discriminator)) {
      seenDiscriminators.add(summary.discriminator);
      console.log(`\nDiscriminator: ${summary.discriminator}`);
      console.log(`  Sample Address: ${summary.address}`);
      console.log(`  Size: ${summary.size} bytes`);
      console.log(`  Lamports: ${summary.lamports}`);
      if (summary.accountType) {
        console.log(`  Decoded Type: ${summary.accountType}`);
        if (summary.decoded) {
          console.log(`  Sample Data: ${JSON.stringify(summary.decoded, null, 2).substring(0, 200)}...`);
        }
      } else {
        console.log(`  Type: ${identifyAccountType(summary.discriminator)}`);
      }
    }
  }

  console.log();
  console.log("=".repeat(80));
  console.log("Performance Summary");
  console.log("=".repeat(80));
  console.log(`Fetch time:    ${fetchDuration}ms (${(fetchDuration / 1000).toFixed(2)}s)`);
  console.log(`Process time:  ${decodeDuration}ms (${(decodeDuration / 1000).toFixed(2)}s)`);
  if (DECODE_ACCOUNTS) {
    console.log(`  - Decoding:  ${decodedCount} accounts`);
    console.log(`  - Failed:    ${decodeErrors} accounts`);
    console.log(`  - Avg per account: ${(decodeDuration / accounts.length).toFixed(2)}ms`);
  }
  console.log(`Total time:    ${fetchDuration + decodeDuration}ms (${((fetchDuration + decodeDuration) / 1000).toFixed(2)}s)`);
  console.log();

  console.log("=".repeat(80));
  console.log("✅ Done!");
  console.log("=".repeat(80));
  console.log();
  console.log("Files saved:");
  console.log(`  - ${accountsFile}`);
  console.log(`  - ${summariesFile}`);
  console.log();
  if (!DECODE_ACCOUNTS) {
    console.log("To decode accounts, run with: npm run save-accounts -- --decode");
    console.log();
  }
  console.log("Next steps:");
  console.log("  1. Inspect discriminators to identify account types");
  console.log("  2. Use decoded data to populate database");
  console.log("  3. Set up real-time sync with Helius webhooks");
}

if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error("Fatal error:", error);
      process.exit(1);
    });
}
