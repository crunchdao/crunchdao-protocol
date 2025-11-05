#!/usr/bin/env node

const { PublicKey } = require("@solana/web3.js");

const COORDINATOR_PROGRAM_ID = "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN";
const CRUNCH_REGISTRATION_STATE_SEED = "crunch_registration_state_2";

async function getCrunchRegistrationStateAddress() {
  const crunchAddress = process.argv[2];

  if (!crunchAddress) {
    console.error("Usage: node get-crunch-registration-state.js <crunch-address>");
    process.exit(1);
  }

  try {
    const crunch = new PublicKey(crunchAddress);
    const programId = new PublicKey(COORDINATOR_PROGRAM_ID);

    // Derive the CrunchRegistrationState PDA
    const [crunchRegistrationStateAddress, bump] = PublicKey.findProgramAddressSync(
      [Buffer.from(CRUNCH_REGISTRATION_STATE_SEED), crunch.toBuffer()],
      programId
    );

    console.log("Crunch Address:", crunchAddress);
    console.log("\nCrunchRegistrationState PDA:", crunchRegistrationStateAddress.toString());
    console.log("Bump:", bump);
  } catch (error) {
    console.error("Error:", error.message);
    process.exit(1);
  }
}

getCrunchRegistrationStateAddress();
