#!/usr/bin/env node

const { Connection, PublicKey } = require("@solana/web3.js");
const { Program, AnchorProvider } = require("@coral-xyz/anchor");

const IDL = require("../target/idl/coordinator.json");

async function fetchCrunchRegistrationState() {
  const stateAddress = process.argv[2];
  const network = process.argv[3] || "mainnet";

  if (!stateAddress) {
    console.error("Usage: node fetch-crunch-registration-state.js <state-address> [network]");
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

  console.log(`Fetching CrunchRegistrationState from ${network}...`);
  console.log(`State address: ${stateAddress}`);

  try {
    const statePubkey = new PublicKey(stateAddress);
    const state = await program.account.crunchRegistrationState.fetch(statePubkey);

    console.log("\n=== CrunchRegistrationState Data ===");
    console.log("Bump:", state.bump);
    console.log("Crunch:", state.crunch.toString());
    console.log("Next Index:", state.nextIndex);
    console.log("====================================");
  } catch (error) {
    console.error("Error fetching state:", error.message);
    process.exit(1);
  }
}

fetchCrunchRegistrationState();
