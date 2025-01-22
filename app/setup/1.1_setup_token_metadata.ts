// This uses "@metaplex-foundation/mpl-token-metadata@2" to create tokens
import "dotenv/config";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import {
  getKeypairFromEnvironment,
  getExplorerLink,
} from "@solana-developers/helpers";
import { AUTHORITY_KEYPAIR, CRNCH_TOKEN } from "../constants_devnet";
import {
  Connection,
  clusterApiUrl,
  PublicKey,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { createMint } from "@solana/spl-token";
import { createCreateMetadataAccountV3Instruction } from "@metaplex-foundation/mpl-token-metadata";

async function main() {
  // Parse command-line arguments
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

  const TOKEN_METADATA_PROGRAM_ID = new PublicKey(
    "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s"
  );

  const metadataData = {
    name: "Crunch",
    symbol: "CRNCH",
    uri: "https://uploader.irys.xyz/4KDnM3sfEApLmBkSDFYwsmd2C78Mhpb8FYCrRuufKzrA",
    sellerFeeBasisPoints: 0,
    creators: null,
    collection: null,
    uses: null,
  };

  const metadataPDAAndBump = PublicKey.findProgramAddressSync(
    [
      Buffer.from("metadata"),
      TOKEN_METADATA_PROGRAM_ID.toBuffer(),
      CRNCH_TOKEN.toBuffer(),
    ],
    TOKEN_METADATA_PROGRAM_ID
  );

  const metadataPDA = metadataPDAAndBump[0];

  const transaction = new Transaction();

  const createMetadataAccountInstruction =
    createCreateMetadataAccountV3Instruction(
      {
        metadata: metadataPDA,
        mint: CRNCH_TOKEN,
        mintAuthority: AUTHORITY_KEYPAIR.publicKey,
        payer: AUTHORITY_KEYPAIR.publicKey,
        updateAuthority: AUTHORITY_KEYPAIR.publicKey,
      },
      {
        createMetadataAccountArgsV3: {
          collectionDetails: null,
          data: metadataData,
          isMutable: true,
        },
      }
    );

  transaction.add(createMetadataAccountInstruction);

  const transactionSignature = await sendAndConfirmTransaction(
    connection,
    transaction,
    [AUTHORITY_KEYPAIR]
  );

  const transactionLink = getExplorerLink(
    "transaction",
    transactionSignature,
    TARGET_ENV
  );

  console.log(`✅ Transaction confirmed, explorer link is: ${transactionLink}`);

  const tokenMintLink = getExplorerLink(
    "address",
    CRNCH_TOKEN.toString(),
    TARGET_ENV
  );

  console.log(`✅ Look at the token mint again: ${tokenMintLink}`);
}

main();
