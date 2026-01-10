import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { readFileSync } from 'fs';
import { join } from 'path';

// Load environment variables
const envPath = join(__dirname, '..', '.env');
const envContent = readFileSync(envPath, 'utf-8');
const TOKEN = envContent.match(/TOKEN_OLDFAITHFUL=(.+)/)?.[1]?.trim();
const ENDPOINT = "crunchda-solanam-d159.mainnet.rpcpool.com:443";

if (!TOKEN) {
  throw new Error('TOKEN_OLDFAITHFUL not found in .env file');
}

// Load the Old Faithful proto file
const PROTO_PATH = join(__dirname, 'old-faithful.proto');
const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const protoDescriptor = grpc.loadPackageDefinition(packageDefinition) as any;
const OldFaithful = protoDescriptor.OldFaithful;

// Create credentials with auth token
const metadata = new grpc.Metadata();
metadata.add('x-token', TOKEN);

const credentials = grpc.credentials.combineChannelCredentials(
  grpc.credentials.createSsl(),
  grpc.credentials.createFromMetadataGenerator((_, callback) => {
    callback(null, metadata);
  })
);

// Create the client
const client = new OldFaithful.OldFaithful(ENDPOINT, credentials);

export interface StreamTransactionsRequest {
  start_slot: number;
  end_slot?: number;
  filter?: {
    vote?: boolean;
    failed?: boolean;
    account_include?: string[];
    account_exclude?: string[];
    account_required?: string[];
  };
}

export interface TransactionResponse {
  transaction?: {
    transaction: string; // base64
    meta: string; // base64
    index: string;
  };
  slot: string;
  blockTime: string;
  index: string;
}

/**
 * Stream transactions from Old Faithful with slot range and filters
 */
export function streamTransactions(
  request: StreamTransactionsRequest,
  onData: (data: TransactionResponse) => void,
  onEnd: () => void,
  onError: (error: Error) => void
) {
  const call = client.StreamTransactions(request);

  call.on('data', onData);
  call.on('end', onEnd);
  call.on('error', onError);

  return call;
}

/**
 * Get the Old Faithful version
 */
export function getVersion(): Promise<{ version: string }> {
  return new Promise((resolve, reject) => {
    client.GetVersion({}, (error: any, response: any) => {
      if (error) {
        reject(error);
      } else {
        resolve(response);
      }
    });
  });
}

// Example usage
if (require.main === module) {
  const COORDINATOR_PROGRAM = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";
  const TARGET_SLOT = 391516702;

  console.log("Old Faithful Node.js Client");
  console.log("===========================\n");

  // Test 1: Get version
  getVersion()
    .then((version) => {
      console.log("✅ Old Faithful version:", version.version);
      console.log();

      // Test 2: Stream transactions
      console.log("Streaming transactions with account_required filter...");
      console.log(`Slot range: ${TARGET_SLOT - 5} to ${TARGET_SLOT + 5}`);
      console.log(`Filter: ${COORDINATOR_PROGRAM}\n`);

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
          console.log(`Transaction ${count}:`);
          console.log(`  Slot: ${data.slot}`);
          console.log(`  Block Time: ${data.blockTime}`);
          console.log(`  Index: ${data.index}`);
          console.log(`  Has transaction data: ${!!data.transaction}`);
          console.log();
        },
        () => {
          console.log(`\n✅ Stream ended. Total transactions: ${count}`);
          process.exit(0);
        },
        (error) => {
          console.error("❌ Error:", error.message);
          process.exit(1);
        }
      );
    })
    .catch((error) => {
      console.error("❌ Failed to get version:", error.message);
      process.exit(1);
    });
}
