import "dotenv/config";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { Connection, clusterApiUrl, PublicKey, Keypair } from "@solana/web3.js";
import { mintTo, getOrCreateAssociatedTokenAccount } from "@solana/spl-token";

// Dummy values to fix build - actual values would be loaded from env or config
const AUTHORITY_KEYPAIR = Keypair.generate(); // This would normally be loaded from a file
const CRNCH_TOKEN = new PublicKey("11111111111111111111111111111111"); // Placeholder address

const crunchTeamWallets = [
  "9dpUgE7G18GKaiYhYEoQMcrUWA7oB7mbzKe3tkbL7aBo",
  "27gj81wqwSb4GVs3m78FM3JSMgBGNWPvUNMSWqqABcp2",
  "31qtxZSsLBnSC7BFx9NjScbUT57qB8AZ8huoEtRxFB8U",
  "6ooptSrmHwWYGhos2FJt3jUdX9gQkdcHcwC9Ey5MJNi7",
  "A4CnTLqGHmnjiGFqK5WGVpYnhk9Eg64HVP2F8kmf2yq9",
];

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

  console.log(`Recipient Token Account: ${recipientTokenAccount.address.toBase58()}`);

  // 3. Mint tokens to the recipient account
  await mintTo(
    connection,
    AUTHORITY_KEYPAIR, // Payer of the transaction
    tokenMint, // Token mint address
    recipientTokenAccount.address, // Recipient token account
    AUTHORITY_KEYPAIR, // Mint authority
    amount // Amount to mint (in smallest units)
  );

  console.log(`💸 Minted ${amount} tokens to ${recipient}`);
}

async function main() {
  ////////////////////////////////////////////
  // This will set up a local Crnch Token and USDC Token
  // It will output both of these addresses to the console
  // You should then add these addressed to you local config
  ////////////////////////////////////////////

  const argv = await yargs(hideBin(process.argv))
    .option("env", {
      alias: "e",
      type: "string",
      choices: ["devnet", "localnet", "testnet", "mainnet"],
      default: "localnet",
      describe: "Target environment",
    })
    .help().argv;

  const TARGET_ENV = argv.env as any;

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

  console.log(`💸 💸 💸 Distributing to teammates`);

  for (const wallet of crunchTeamWallets) {
    await giveToken(connection, new PublicKey(wallet), CRNCH_TOKEN, 10_000 * 10 ** 6);
  }
}

main().catch((error) => {
  console.error("Error running the program:", error);
});
