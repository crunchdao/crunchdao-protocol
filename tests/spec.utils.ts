/* eslint-disable @typescript-eslint/no-require-imports */
import { Keypair } from "@solana/web3.js";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import * as anchor from "@coral-xyz/anchor";

import { Coordinator } from "../target/types/coordinator";
const IDL = require("../target/idl/coordinator.json");

export async function setupProgram(walletKeypair: Keypair) {
  let provider = anchor.AnchorProvider.env();
  const walletWrapper = new anchor.Wallet(walletKeypair);
  provider = new AnchorProvider(provider.connection, walletWrapper);
  return new Program(IDL as Coordinator, provider);
}
