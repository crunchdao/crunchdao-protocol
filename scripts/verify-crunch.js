#!/usr/bin/env node

const { Connection, PublicKey } = require("@solana/web3.js");
const { Program, AnchorProvider } = require("@coral-xyz/anchor");
const fs = require("fs");
const path = require("path");

const IDL = require("../target/idl/coordinator.json");

const COORDINATOR_PROGRAM_ID = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";
const CRUNCH_SEED = "crunch";
const CHECKPOINT_CLAIM_RECORD_SEED = "payout_checkpoint_claim_record";

async function verifyCrunch() {
  const crunchName = process.argv[2];
  const outputFile = process.argv[3];
  const network = process.argv[4] || "mainnet";

  if (!crunchName || !outputFile) {
    console.error("Usage: node verify-crunch.js <crunch-name> <output-file> [network]");
    console.error("Example: node verify-crunch.js bird-game-v1.0 results.log mainnet");
    process.exit(1);
  }

  // Connect to Solana
  const rpcUrl =
    network === "mainnet"
      ? "https://mainnet.helius-rpc.com/?api-key=4d96182e-e611-482d-b8dc-c29b19dc8f7a"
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

  console.log(`Verifying crunch on ${network}...`);
  console.log(`Crunch name: ${crunchName}`);

  try {
    const programId = new PublicKey(COORDINATOR_PROGRAM_ID);

    // Derive crunch PDA from name
    const [crunchAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from(CRUNCH_SEED), Buffer.from(crunchName)],
      programId
    );

    console.log(`Crunch address: ${crunchAddress.toString()}`);
    console.log(`Fetching crunch data...`);

    // Fetch the crunch account
    const crunch = await program.account.crunch.fetch(crunchAddress);

    console.log(`Crunch found: ${crunch.name}`);
    console.log(`Total crunchers in list: ${crunch.crunchers.length}`);
    console.log(`\nProcessing crunchers...`);

    const output = [];
    const results = [];

    output.push("# Crunch Verification Report");
    output.push(`# Crunch Name: ${crunchName}`);
    output.push(`# Crunch Address: ${crunchAddress.toString()}`);
    output.push(`# Network: ${network}`);
    output.push(`# Generated: ${new Date().toISOString()}`);
    output.push(`# Total Crunchers: ${crunch.crunchers.length}`);
    output.push("#");
    output.push(
      "# Format: List Index | Cruncher Address | ClaimRecord Address | ClaimRecord Index | Status"
    );
    output.push("");

    for (let i = 0; i < crunch.crunchers.length; i++) {
      const cruncherAddress = crunch.crunchers[i];
      const listIndex = i;

      try {
        // Derive CheckpointClaimRecord PDA
        const [checkpointClaimRecordAddress] = PublicKey.findProgramAddressSync(
          [
            Buffer.from(CHECKPOINT_CLAIM_RECORD_SEED),
            crunchAddress.toBuffer(),
            cruncherAddress.toBuffer(),
          ],
          programId
        );

        // Fetch the CheckpointClaimRecord account
        const claimRecord = await program.account.checkpointClaimRecord.fetch(
          checkpointClaimRecordAddress
        );

        const cruncherIndex = claimRecord.cruncherIndex;
        const match = listIndex === cruncherIndex;

        results.push({
          listIndex,
          cruncherAddress: cruncherAddress.toString(),
          claimRecordAddress: checkpointClaimRecordAddress.toString(),
          cruncherIndex,
          match,
        });

        const matchIndicator = match ? "✓" : "✗ MISMATCH";
        const line = `${listIndex
          .toString()
          .padStart(
            4
          )} | ${cruncherAddress.toString()} | ${checkpointClaimRecordAddress.toString()} | ${cruncherIndex
          .toString()
          .padStart(4)} | ${matchIndicator}`;
        output.push(line);

        console.log(`[${i + 1}/${crunch.crunchers.length}] ${line}`);
      } catch (error) {
        const line = `${listIndex
          .toString()
          .padStart(4)} | ${cruncherAddress.toString()} | ERROR | - | ${error.message}`;
        output.push(line);
        console.log(`[${i + 1}/${crunch.crunchers.length}] ${line}`);
      }

      // Add a small delay to avoid rate limiting
      if ((i + 1) % 5 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 500));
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
          output.push(`#   List Index ${r.listIndex} -> ClaimRecord Index ${r.cruncherIndex}`);
          output.push(`#       Cruncher: ${r.cruncherAddress}`);
          output.push(`#       ClaimRecord: ${r.claimRecordAddress}`);
        });
    }

    // Write to output file
    const outputPath = path.resolve(outputFile);
    fs.writeFileSync(outputPath, output.join("\n"));

    console.log(`\nVerification complete!`);
    console.log(`Total processed: ${totalProcessed}`);
    console.log(`Matches: ${matches}`);
    console.log(`Mismatches: ${mismatches}`);
    console.log(`\nResults saved to: ${outputPath}`);
  } catch (error) {
    console.error("Error:", error);
    if (error.message.includes("Account does not exist")) {
      console.error(`\nCrunch "${crunchName}" not found on ${network}`);
    }
    process.exit(1);
  }
}

verifyCrunch();
