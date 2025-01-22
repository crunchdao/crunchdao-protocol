// Here we export some useful types and functions for interacting with the Anchor program.
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import CrunchIDL from "../target/idl/crunch.json";
import type { Crunch } from "../target/types/crunch";

// Re-export the generated IDL and type
export { Crunch, CrunchIDL };

// The programId is imported from the program IDL.
export const CRUNCH_PROGRAM_ID = new PublicKey(CrunchIDL.address);

// This is a helper function to get the Basic Anchor program.
export function getCrunchProgram(provider: AnchorProvider): Program<Crunch> {
  return new Program(CrunchIDL as Crunch, provider);
}
