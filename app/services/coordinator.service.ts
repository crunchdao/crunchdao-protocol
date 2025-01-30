import * as anchor from "@coral-xyz/anchor";
import { IdlAccounts } from "@coral-xyz/anchor";

import { PublicKey } from "@solana/web3.js";
import { Coordinator } from "../../target/types/coordinator";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

import log from "../utils/logging";

const COORDINATOR_SEED = "coordinator";
const COORDINATOR_CONFIG_SEED = "config";

export async function createCoordinatorConfig(
  coordinatorProgram: anchor.Program<Coordinator>,
  config: CoordinatorConfig
): Promise<string> {
  return await coordinatorProgram.methods.initConfig(config).rpc();
}

export async function updateCoordinatorUSDCMint(
  coordinatorProgram: anchor.Program<Coordinator>,
  usdcMint: PublicKey
): Promise<string> {
  return await coordinatorProgram.methods
    .updateCoordinatorUsdcmint(usdcMint)
    .rpc();
}

export async function registerCoordinator(
  coordinatorProgram: anchor.Program<Coordinator>,
  keypair: anchor.web3.Keypair,
  name: string
): Promise<string> {
  return await coordinatorProgram.methods
    .registerCoordinator(name)
    .accounts({
      signer: keypair.publicKey,
    })
    .signers([keypair])
    .rpc();
}

export async function approveCoordinator(
  coordinatorProgram: anchor.Program<Coordinator>,
  signer: PublicKey,
  coordinatorPubkey: PublicKey
): Promise<string> {
  return await coordinatorProgram.methods
    .approveCoordinator(coordinatorPubkey)
    .accounts({
      signer,
    })
    .rpc();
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

export const getCoordinator = async (
  program: anchor.Program<Coordinator>,
  ownerKey: PublicKey
) => {
  const address = getCoordinatorAddress(program, ownerKey);
  log.info("coordinatorAccount", address.toBase58());
  return await program.account.coordinator.fetch(address);
};

export const getCoordinatorConfigAddress = (
  program: anchor.Program<Coordinator>
) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(COORDINATOR_CONFIG_SEED)],
    program.programId
  )[0];
};

export const getCoordinatorConfig = async (
  program: anchor.Program<Coordinator>
) => {
  const address = getCoordinatorConfigAddress(program);
  return await program.account.coordinatorConfig.fetch(address);
};
