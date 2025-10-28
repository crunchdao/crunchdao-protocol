import { PublicKey } from "@solana/web3.js";

import { CoordinatorPoolIDL, StakingIDL } from "@crunchdao/programs";

const STAKING_PROGRAM_ADDRESS = new PublicKey(StakingIDL.address);
const COORDINATOR_POOL_PROGRAM_ADDRESS = new PublicKey(CoordinatorPoolIDL.address);

const STAKING_ACCOUNT_SEED = "staking_account";
const DEPOSIT_SEED = "deposit";
const STAKING_POSITIONS_SEED = "staking_positions";
const DELEGATION_RECORD_SEED = "delegation_record";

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

export const getDelegationRecordAddress = (coordinator: PublicKey, stakingAccount: PublicKey) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(DELEGATION_RECORD_SEED), coordinator.toBuffer(), stakingAccount.toBuffer()],
    COORDINATOR_POOL_PROGRAM_ADDRESS
  )[0];
};
