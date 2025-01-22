import { PublicKey } from "@solana/web3.js";
import StakingIDL from "../target/idl/staking.json";
import type { Staking } from "../target/types/staking";
import { AnchorProvider, Program } from "@coral-xyz/anchor";

// Re-export the generated IDL and type
export { Staking, StakingIDL };

// The programId is imported from the program IDL.
export const STAKING_PROGRAM_ID = new PublicKey(StakingIDL.address);

// This is a helper function to get the Basic Anchor program.
export function getStakingProgram(provider: AnchorProvider): Program<Staking> {
  return new Program(StakingIDL as Staking, provider);
}
