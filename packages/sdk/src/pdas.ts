import { Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";

import { Coordinator, CoordinatorIDL, CoordinatorPoolIDL, StakingIDL } from "@crunchdao/programs";
import { SEASONS_SEED } from "./services/coordinator-pool";
import { getConstantValue } from "./utils";

const STAKING_PROGRAM_ADDRESS = new PublicKey(StakingIDL.address);
const COORDINATOR_POOL_PROGRAM_ADDRESS = new PublicKey(CoordinatorPoolIDL.address);
const COORDINATOR_PROGRAM_ADDRESS = new PublicKey(CoordinatorIDL.address);

const STAKING_ACCOUNT_SEED = "staking_account";
const DEPOSIT_SEED = "deposit";
const DEPOSIT_AUTHORITY_SEED = "deposit_authority";
const STAKING_POSITIONS_SEED = "staking_positions";
const DELEGATION_RECORD_SEED = "delegation_record";
const PAYOUT_CHECKPOINT_CLAIM_RECORD_SEED = "payout_checkpoint_claim_record";
const COORDINATOR_SEED = "coordinator";
const COORDINATOR_CRUNCHES_SEED = "coordinator_crunches";

export const getHotkeyAddress = (
  coordinatorProgram: Program<Coordinator>,
  walletAddress: PublicKey
) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(getConstantValue(coordinatorProgram, "smpHotkey")), walletAddress.toBuffer()],
    COORDINATOR_PROGRAM_ADDRESS
  )[0];
};

export const getCoordinatorAddress = (walletAddress: PublicKey) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(COORDINATOR_SEED), walletAddress.toBuffer()],
    COORDINATOR_PROGRAM_ADDRESS
  )[0];
};

export const getCrunchModelsConfigAddress = (
  coordinatorProgram: Program<Coordinator>,
  crunchAddress: PublicKey
) => {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from(getConstantValue(coordinatorProgram, "crunchModelsConfigSeed")),
      crunchAddress.toBuffer(),
    ],
    COORDINATOR_PROGRAM_ADDRESS
  )[0];
};

export const getCoordinatorCrunchesAddress = (walletAddress: PublicKey) => {
  const coordinatorAddress = getCoordinatorAddress(walletAddress);
  return PublicKey.findProgramAddressSync(
    [Buffer.from(COORDINATOR_CRUNCHES_SEED), coordinatorAddress.toBuffer()],
    COORDINATOR_PROGRAM_ADDRESS
  )[0];
};

export const getStakingAccountAddress = (walletAddress: PublicKey) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(STAKING_ACCOUNT_SEED), walletAddress.toBuffer()],
    STAKING_PROGRAM_ADDRESS
  )[0];
};

export const getStakingPositionsAddress = (stakingAccountAddress: PublicKey) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(STAKING_POSITIONS_SEED), stakingAccountAddress.toBuffer()],
    STAKING_PROGRAM_ADDRESS
  )[0];
};

export const getDepositAddress = (walletAddress: PublicKey) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(DEPOSIT_SEED), walletAddress.toBuffer()],
    STAKING_PROGRAM_ADDRESS
  )[0];
};

export const getDepositAuthorityAddress = (stakeAccountAddress: PublicKey) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(DEPOSIT_AUTHORITY_SEED), stakeAccountAddress.toBuffer()],
    STAKING_PROGRAM_ADDRESS
  )[0];
};

export const getDelegationRecordAddress = (coordinator: PublicKey, stakingAccount: PublicKey) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(DELEGATION_RECORD_SEED), coordinator.toBuffer(), stakingAccount.toBuffer()],
    COORDINATOR_POOL_PROGRAM_ADDRESS
  )[0];
};

export const getPayoutClaimRecordAddress = (
  crunchAddress: PublicKey,
  cruncherAddress: PublicKey
) => {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from(PAYOUT_CHECKPOINT_CLAIM_RECORD_SEED),
      crunchAddress.toBuffer(),
      cruncherAddress.toBuffer(),
    ],
    COORDINATOR_PROGRAM_ADDRESS
  )[0];
};

export const getSeasonsAddress = () => {
  const [seasonsPda] = PublicKey.findProgramAddressSync(
    [Buffer.from(SEASONS_SEED)],
    COORDINATOR_POOL_PROGRAM_ADDRESS
  );
  return seasonsPda;
};

// Crunch Model Staking PDAs
const CRUNCH_MODEL_POOL_SEED = "crunch_model_pool";
const CRUNCH_MODEL_POOL_SHARD_SEED = "crunch_model_pool_shard";
const CRUNCH_MODEL_CLAIM_RECORD_SEED = "crunch_model_claim_record";
const CRUNCHER_SEED = "cruncher";

export const getCrunchModelPoolAddress = (crunchAddress: PublicKey) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(CRUNCH_MODEL_POOL_SEED), crunchAddress.toBuffer()],
    COORDINATOR_POOL_PROGRAM_ADDRESS
  )[0];
};

export const getCrunchModelShardAddress = (
  crunchModelPoolAddress: PublicKey,
  shardIndex: number
) => {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from(CRUNCH_MODEL_POOL_SHARD_SEED),
      crunchModelPoolAddress.toBuffer(),
      Buffer.from([shardIndex]),
    ],
    COORDINATOR_POOL_PROGRAM_ADDRESS
  )[0];
};

export const getCrunchModelRewardsAddress = (crunchAddress: PublicKey, epoch: bigint) => {
  const epochBuffer = Buffer.alloc(8);
  epochBuffer.writeBigUInt64LE(epoch);
  return PublicKey.findProgramAddressSync(
    [Buffer.from(CRUNCH_MODEL_POOL_SEED), crunchAddress.toBuffer(), epochBuffer],
    COORDINATOR_POOL_PROGRAM_ADDRESS
  )[0];
};

export const getCrunchModelClaimRecordAddress = (
  crunchAddress: PublicKey,
  cruncherAddress: PublicKey
) => {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from(CRUNCH_MODEL_CLAIM_RECORD_SEED),
      crunchAddress.toBuffer(),
      cruncherAddress.toBuffer(),
    ],
    COORDINATOR_POOL_PROGRAM_ADDRESS
  )[0];
};

export const getCruncherAddress = (walletAddress: PublicKey) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(CRUNCHER_SEED), walletAddress.toBuffer()],
    COORDINATOR_PROGRAM_ADDRESS
  )[0];
};
