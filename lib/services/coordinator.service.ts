import * as anchor from "@coral-xyz/anchor";
import { IdlAccounts } from "@coral-xyz/anchor";

import { PublicKey } from "@solana/web3.js";
import { Coordinator } from "../../target/types/coordinator";
import { bs58 } from "@coral-xyz/anchor/dist/cjs/utils/bytes";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

import log from "../utils/logging";
import { getConstantIntValue } from "../utils/idlutils";

const COORDINATOR_SEED = "coordinator";
const COORDINATOR_CONFIG_SEED = "config";

export async function createCoordinatorConfig(
  coordinatorProgram: anchor.Program<Coordinator>,
  config: CoordinatorConfig
): Promise<string> {
  return await coordinatorProgram.methods.initConfig(config).rpc();
}

export async function registerCoordinator(
  coordinatorProgram: anchor.Program<Coordinator>,
  name: string
): Promise<string> {
  const maxCoordinatorNameLength = getConstantIntValue(
    coordinatorProgram,
    "maxCoordinatorNameLength"
  );
  if (name.length > maxCoordinatorNameLength) {
    throw new Error(`Coordinator name can be maximal ${maxCoordinatorNameLength} characters`);
  }
  return await coordinatorProgram.methods.registerCoordinator(name).rpc();
}

export async function approveCoordinator(
  coordinatorProgram: anchor.Program<Coordinator>,
  coordinatorPubkey: PublicKey
): Promise<string> {
  return await coordinatorProgram.methods
    .approveCoordinator()
    .accounts({
      coordinatorAuthority: coordinatorPubkey,
    })
    .rpc();
}

export async function rejectCoordinator(
  coordinatorProgram: anchor.Program<Coordinator>,
  coordinatorPubkey: PublicKey
): Promise<string> {
  return await coordinatorProgram.methods
    .rejectCoordinator()
    .accounts({
      coordinatorAuthority: coordinatorPubkey,
    })
    .rpc();
}

export async function updateClaimExpirySeconds(
  coordinatorProgram: anchor.Program<Coordinator>,
  claimExpirySeconds: number
): Promise<string> {
  return await coordinatorProgram.methods.updateClaimExpirySeconds(claimExpirySeconds).rpc();
}

export const getCoordinatorAddress = (
  program: anchor.Program<Coordinator>,
  ownerKey: PublicKey
) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(COORDINATOR_SEED), ownerKey.toBuffer()],
    program.programId
  )[0];
};

export const getCoordinator = async (program: anchor.Program<Coordinator>, ownerKey: PublicKey) => {
  const address = getCoordinatorAddress(program, ownerKey);
  log.info("coordinatorAccount", address.toBase58());
  return await program.account.coordinator.fetch(address);
};

export const getCoordinatorConfigAddress = (program: anchor.Program<Coordinator>) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(COORDINATOR_CONFIG_SEED)],
    program.programId
  )[0];
};

export const getCoordinatorConfig = async (program: anchor.Program<Coordinator>) => {
  const address = getCoordinatorConfigAddress(program);
  return await program.account.coordinatorConfig.fetch(address);
};

export const getActiveCoordinator = async (program: anchor.Program<Coordinator>) => {
  return await program.account.coordinator.all([
    {
      memcmp: {
        offset: 8, // Offset for the `status` field in the coordinator data
        bytes: bs58.encode([1]), // Active status as a single byte
      },
    },
  ]);
};
