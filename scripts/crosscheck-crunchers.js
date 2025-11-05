#!/usr/bin/env node

const { Connection, PublicKey } = require("@solana/web3.js");
const { Program, AnchorProvider } = require("@coral-xyz/anchor");
const fs = require("fs");
const path = require("path");

const IDL = require("../target/idl/coordinator.json");

const COORDINATOR_PROGRAM_ID = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";
const CHECKPOINT_CLAIM_RECORD_SEED = "payout_checkpoint_claim_record";

async function crosscheckCrunchers() {
  const crunchAddress = process.argv[2];
  const inputFile = process.argv[3];
  const outputFile = process.argv[4];
  const network = process.argv[5] || "devnet";

  if (!crunchAddress || !inputFile || !outputFile) {
    console.error(
      "Usage: node crosscheck-crunchers.js <crunch-address> <input-file> <output-file> [network]"
    );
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

  console.log(`Processing crunchers from ${network}...`);
  console.log(`Crunch address: ${crunchAddress}`);

  try {
    const crunch = new PublicKey(crunchAddress);
    const programId = new PublicKey(COORDINATOR_PROGRAM_ID);

    // Read cruncher addresses from file
    const inputPath = path.resolve(inputFile);
    const cruncherAddresses = fs
      .readFileSync(inputPath, "utf-8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    console.log(`Found ${cruncherAddresses.length} cruncher addresses to process`);

    const results = [];
    const output = [];

    output.push("# Cruncher Crosscheck Report");
    output.push(`# Crunch: ${crunchAddress}`);
    output.push(`# Network: ${network}`);
    output.push(`# Generated: ${new Date().toISOString()}`);
    output.push("#");
    output.push("# Format: List Index | Cruncher Address | Cruncher Index from ClaimRecord");
    output.push("");

    for (let i = 0; i < cruncherAddresses.length; i++) {
      const cruncherAddress = cruncherAddresses[i];
      const listIndex = i;

      try {
        const cruncher = new PublicKey(cruncherAddress);

        // Derive CheckpointClaimRecord PDA
        const [checkpointClaimRecordAddress] = PublicKey.findProgramAddressSync(
          [Buffer.from(CHECKPOINT_CLAIM_RECORD_SEED), crunch.toBuffer(), cruncher.toBuffer()],
          programId
        );

        // Fetch the CheckpointClaimRecord account
        const claimRecord = await program.account.checkpointClaimRecord.fetch(
          checkpointClaimRecordAddress
        );

        const cruncherIndex = claimRecord.cruncherIndex;

        results.push({
          listIndex,
          cruncherAddress,
          cruncherIndex,
          match: listIndex === cruncherIndex,
        });

        const matchIndicator = listIndex === cruncherIndex ? "✓" : "✗ MISMATCH";
        const line = `${listIndex.toString().padStart(3)} | ${cruncherAddress} | ${cruncherIndex
          .toString()
          .padStart(3)} ${matchIndicator}`;
        output.push(line);

        console.log(`[${i + 1}/${cruncherAddresses.length}] ${line}`);
      } catch (error) {
        const line = `${listIndex.toString().padStart(3)} | ${cruncherAddress} | ERROR: ${
          error.message
        }`;
        output.push(line);
        console.log(`[${i + 1}/${cruncherAddresses.length}] ${line}`);
      }
    }

    // Add summary
    output.push("");
    output.push("# Summary");
    const totalProcessed = results.length;
    const matches = results.filter((r) => r.match).length;
    const mismatches = results.filter((r) => !r.match).length;

    output.push(`# Total processed: ${totalProcessed}`);
    output.push(`# Matches: ${matches}`);
    output.push(`# Mismatches: ${mismatches}`);

    if (mismatches > 0) {
      output.push("");
      output.push("# Mismatches:");
      results
        .filter((r) => !r.match)
        .forEach((r) => {
          output.push(
            `#   List Index ${r.listIndex} -> Cruncher Index ${r.cruncherIndex} (${r.cruncherAddress})`
          );
        });
    }

    // Write to output file
    const outputPath = path.resolve(outputFile);
    fs.writeFileSync(outputPath, output.join("\n"));

    console.log(`\nCrosscheck complete!`);
    console.log(`Total processed: ${totalProcessed}`);
    console.log(`Matches: ${matches}`);
    console.log(`Mismatches: ${mismatches}`);
    console.log(`\nResults saved to: ${outputPath}`);
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  }
}

crosscheckCrunchers();
