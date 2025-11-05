#!/usr/bin/env node

const { PublicKey } = require("@solana/web3.js");

const COORDINATOR_PROGRAM_ID = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";
const CRUNCHER_SEED = "cruncher";
const CHECKPOINT_CLAIM_RECORD_SEED = "payout_checkpoint_claim_record";

async function getCheckpointClaimRecordAddress() {
  const walletAddress = process.argv[2];
  const crunchAddress = process.argv[3];

  if (!walletAddress || !crunchAddress) {
    console.error("Usage: node get-checkpoint-claim-record.js <wallet-address> <crunch-address>");
    process.exit(1);
  }

  try {
    const wallet = new PublicKey(walletAddress);
    const crunch = new PublicKey(crunchAddress);
    const programId = new PublicKey(COORDINATOR_PROGRAM_ID);

    // Step 1: Derive the Cruncher PDA from the wallet address
    const [cruncherAddress, cruncherBump] = PublicKey.findProgramAddressSync(
      [Buffer.from(CRUNCHER_SEED), wallet.toBuffer()],
      programId
    );

    console.log("Wallet Address:", walletAddress);
    console.log("Crunch Address:", crunchAddress);
    console.log("\nCruncher PDA:", cruncherAddress.toString());
    console.log("Cruncher Bump:", cruncherBump);

    // Step 2: Derive the CheckpointClaimRecord PDA from the crunch and cruncher addresses
    const [checkpointClaimRecordAddress, checkpointClaimRecordBump] = PublicKey.findProgramAddressSync(
      [
        Buffer.from(CHECKPOINT_CLAIM_RECORD_SEED),
        crunch.toBuffer(),
        cruncherAddress.toBuffer()
      ],
      programId
    );

    console.log("\nCheckpointClaimRecord PDA:", checkpointClaimRecordAddress.toString());
    console.log("CheckpointClaimRecord Bump:", checkpointClaimRecordBump);
  } catch (error) {
    console.error("Error:", error.message);
    process.exit(1);
  }
}

getCheckpointClaimRecordAddress();
