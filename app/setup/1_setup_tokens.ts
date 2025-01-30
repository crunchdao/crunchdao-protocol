import "dotenv/config";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import {
  getKeypairFromEnvironment,
  getExplorerLink,
} from "@solana-developers/helpers";

import { Connection, clusterApiUrl, PublicKey } from "@solana/web3.js";
import {
  createMint,
  mintTo,
  getOrCreateAssociatedTokenAccount,
} from "@solana/spl-token";
import { AUTHORITY_KEYPAIR } from "../constants_devnet";

const coordinatorPublicKey = new PublicKey(
  "2VfSphzsSWQxSP29JMXUwqsbkbLdqqRPY5unziVkCko2"
);
const userPubkey = new PublicKey(
  "AKo4w2NtYWBH36DiWvduwLHvM3WvA7wNSmS4QJ3m9adG"
);

async function giveToken(
  connection: Connection,
  recipient: PublicKey,
  tokenMint: PublicKey,
  amount: number
) {
  const recipientTokenAccount = await getOrCreateAssociatedTokenAccount(
    connection,
    AUTHORITY_KEYPAIR, // Payer of the transaction
    tokenMint, // Token mint address
    recipient // Owner of the new token account
  );

  console.log(
    `Recipient Token Account: ${recipientTokenAccount.address.toBase58()}`
  );

  // 3. Mint tokens to the recipient account
  await mintTo(
    connection,
    AUTHORITY_KEYPAIR, // Payer of the transaction
    tokenMint, // Token mint address
    recipientTokenAccount.address, // Recipient token account
    AUTHORITY_KEYPAIR, // Mint authority
    amount // Amount to mint (in smallest units)
  );

  console.log(
    `💸 Minted ${amount} tokens to ${recipient} into token account ${recipientTokenAccount.address.toBase58()}`
  );
}

async function main() {
  ////////////////////////////////////////////
  // This will set up a local Crnch Token and USDC Token
  // It will output both of these addresses to the console
  // You should then add these addressed to you local config
  ////////////////////////////////////////////

  const argv = yargs(hideBin(process.argv))
    .option("env", {
      alias: "e",
      type: "string",
      choices: ["devnet", "localnet", "testnet", "mainnet"],
      default: "localnet",
      describe: "Target environment",
    })
    .help().argv;

  const TARGET_ENV = argv.env;

  let connection: Connection;
  if (TARGET_ENV === "localnet") {
    const LOCALNET_URL = "http://127.0.0.1:8899";
    connection = new Connection(LOCALNET_URL);
  } else {
    connection = new Connection(clusterApiUrl(TARGET_ENV));
  }

  console.log(
    `🔑 We've loaded our keypair securely, using an env file! Our public key is: ${AUTHORITY_KEYPAIR.publicKey.toBase58()}`
  );

  console.log(
    `Creating the Crnch Token, with Auth Keypair: ${AUTHORITY_KEYPAIR.publicKey}`
  );

  ////////////////////////////////////////////
  // Create Crnch Token
  ////////////////////////////////////////////
  const crunchDecimals = 8;
  const crunchMultiplier = 10 ** crunchDecimals;
  const crunchTokenMintAccount = await createMint(
    connection,
    AUTHORITY_KEYPAIR,
    AUTHORITY_KEYPAIR.publicKey,
    AUTHORITY_KEYPAIR.publicKey,
    crunchDecimals
  );
  console.log(`✅ Crnch Token Created: ${crunchTokenMintAccount}`);
  console.log(`Creating Crnch Token Accounts for Coordinator`);
  await giveToken(
    connection,
    coordinatorPublicKey,
    crunchTokenMintAccount,
    10_000 * crunchMultiplier
  );
  console.log(`Creating Crnch Token Accounts for User`);
  await giveToken(
    connection,
    userPubkey,
    crunchTokenMintAccount,
    10_000 * crunchMultiplier
  );

  ////////////////////////////////////////////
  // Create USDC Token
  ////////////////////////////////////////////
  const usdcDecimals = 6;
  const usdchMultiplier = 10 ** usdcDecimals;
  const usdcTokenMintAccount = await createMint(
    connection,
    AUTHORITY_KEYPAIR,
    AUTHORITY_KEYPAIR.publicKey,
    AUTHORITY_KEYPAIR.publicKey,
    usdcDecimals
  );
  console.log(`✅ Test USDC Token Created: ${usdcTokenMintAccount}`);
  console.log(`Creating USDC Token Accounts for Coordinator`);
  await giveToken(
    connection,
    coordinatorPublicKey,
    usdcTokenMintAccount,
    10_000 * usdchMultiplier
  );
  console.log(`Creating USDC Token Accounts for User`);
  await giveToken(
    connection,
    userPubkey,
    usdcTokenMintAccount,
    10_000 * usdchMultiplier
  );
}

main().catch((error) => {
  console.error("Error running the program:", error);
});
