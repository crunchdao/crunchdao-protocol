#!/usr/bin/env node

const { Connection, PublicKey } = require("@solana/web3.js");
const { Program, AnchorProvider, Wallet } = require("@coral-xyz/anchor");
const fs = require("fs");
const path = require("path");

const IDL = require("../target/idl/coordinator.json");

async function exportCrunchers() {
  const crunchAddress = process.argv[2];
  const outputFile = process.argv[3];
  const network = process.argv[4] || "devnet";

  if (!crunchAddress || !outputFile) {
    console.error("Usage: node export-crunchers.js <crunch-address> <output-file> [network]");
    process.exit(1);
  }

  // Connect to Solana
  const rpcUrl =
    network === "mainnet"
      ? "https://api.mainnet-beta.solana.com"
      : network === "devnet"
      ? "https://api.devnet.solana.com"
      : "http://127.0.0.1:8899";

  const connection = new Connection(rpcUrl, "confirmed");

  // Create a dummy wallet (we're only reading data)
  const dummyKeypair = new Uint8Array(64).fill(0);
  const dummyPublicKey = new PublicKey("11111111111111111111111111111111");

  const wallet = {
    publicKey: dummyPublicKey,
    signTransaction: async (tx) => tx,
    signAllTransactions: async (txs) => txs,
  };

  const provider = new AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });

  const program = new Program(IDL, provider);

  console.log(`Fetching crunch data from ${network}...`);
  console.log(`Crunch address: ${crunchAddress}`);

  try {
    const crunchPubkey = new PublicKey(crunchAddress);
    const crunch = await program.account.crunch.fetch(crunchPubkey);

    console.log(`Crunch name: ${crunch.name}`);
    console.log(`Total crunchers: ${crunch.crunchers.length}`);

    // Extract cruncher addresses
    const cruncherAddresses = crunch.crunchers.map((cruncher) =>
      cruncher.toString()
    );

    // Write to file
    const outputPath = path.resolve(outputFile);
    fs.writeFileSync(outputPath, cruncherAddresses.join("\n"));

    console.log(`\nExported ${cruncherAddresses.length} cruncher addresses to ${outputPath}`);
  } catch (error) {
    console.error("Error fetching crunch data:", error);
    process.exit(1);
  }
}

exportCrunchers();
