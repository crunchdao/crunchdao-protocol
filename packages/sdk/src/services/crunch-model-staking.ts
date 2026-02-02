import { Program, BN } from "@coral-xyz/anchor";
import { CoordinatorPool, Staking, StakingIDL } from "@crunchdao/programs";
import { PublicKey, TransactionInstruction, SystemProgram } from "@solana/web3.js";
import {
  getCrunchModelPoolAddress,
  getCrunchModelShardAddress,
  getCrunchModelRewardsAddress,
  getCrunchModelClaimRecordAddress,
  getCoordinatorAddress,
  getCruncherAddress,
  getPayoutClaimRecordAddress,
} from "../pdas";
import {
  getCoordinatorPoolConfigPDA,
  getCoordinatorPoolConfig,
} from "./coordinator-pool/coordinator-pool-proxy";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";

// Seed constants
//const CRUNCH_MODEL_POOL_SEED = "crunch_model_pool";
//const CRUNCH_MODEL_POOL_SHARD_SEED = "crunch_model_pool_shard";
const STAKING_CONFIG_SEED = "staking_config_v4";
const STAKING_ACCOUNT_SEED = "staking_account";
const DEPOSIT_SEED = "deposit";
const DEPOSIT_AUTHORITY_SEED = "deposit_authority";
const STAKING_POSITIONS_SEED = "staking_positions-2";

const STAKING_PROGRAM_ADDRESS = new PublicKey(StakingIDL.address);

export interface CruncherModelAdvanceRequest {
  model: PublicKey;
  modelShardIndex: number;
  corr: bigint;
  mmc: bigint;
}

/**
 * Get the staking positions address for a wallet
 */
export const getStakingPositionsAddress = (walletAddress: PublicKey) => {
  return PublicKey.createWithSeed(walletAddress, STAKING_POSITIONS_SEED, STAKING_PROGRAM_ADDRESS);
};

/**
 * Initialize a crunch model pool for a crunch competition
 */
export async function initializeCrunchModelPoolInstruction(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  crunchAddress: PublicKey,
  stakingThreshold: bigint,
  cFac: bigint,
  mmFac: bigint,
  signer: PublicKey
): Promise<TransactionInstruction> {
  const coordinatorAddress = getCoordinatorAddress(signer);
  const crunchModelPoolAddress = getCrunchModelPoolAddress(crunchAddress);
  const firstShardAddress = getCrunchModelShardAddress(crunchModelPoolAddress, 0);

  return await coordinatorPoolProgram.methods
    .initializeCrunchModelPool(
      new BN(stakingThreshold.toString()),
      new BN(cFac.toString()),
      new BN(mmFac.toString())
    )
    .accountsPartial({
      payer: signer,
      coordinator: coordinatorAddress,
      crunchModelPool: crunchModelPoolAddress,
      firstShard: firstShardAddress,
      crunch: crunchAddress,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

/**
 * Add a model to the crunch model pool
 */
export async function addModelInstruction(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  crunchAddress: PublicKey,
  crunchModelsAddress: PublicKey,
  modelAddress: PublicKey,
  modelOwnerWallet: PublicKey,
  modelShardIndex: number,
  signer: PublicKey
): Promise<TransactionInstruction> {
  const coordinatorAddress = getCoordinatorAddress(signer);
  const crunchModelPoolAddress = getCrunchModelPoolAddress(crunchAddress);
  const shardAddress = getCrunchModelShardAddress(crunchModelPoolAddress, modelShardIndex);
  const cruncherAddress = getCruncherAddress(modelOwnerWallet);
  const payoutClaimRecordAddress = getPayoutClaimRecordAddress(crunchAddress, cruncherAddress);

  return await coordinatorPoolProgram.methods
    .addCrunchModel(modelShardIndex)
    .accountsPartial({
      payer: signer,
      coordinator: coordinatorAddress,
      crunch: crunchAddress,
      crunchModels: crunchModelsAddress,
      model: modelAddress,
      payoutClaimRecord: payoutClaimRecordAddress,
      crunchModelPool: crunchModelPoolAddress,
      currentShard: shardAddress,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

/**
 * Update staking threshold for a crunch model pool
 */
export async function updateStakingThresholdInstruction(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  crunchAddress: PublicKey,
  stakingThreshold: bigint,
  signer: PublicKey
): Promise<TransactionInstruction> {
  const coordinatorAddress = getCoordinatorAddress(signer);
  const crunchModelPoolAddress = getCrunchModelPoolAddress(crunchAddress);

  return await coordinatorPoolProgram.methods
    .updateModelPoolStakingThreshold(new BN(stakingThreshold.toString()))
    .accountsPartial({
      payer: signer,
      coordinator: coordinatorAddress,
      crunch: crunchAddress,
      crunchModelPool: crunchModelPoolAddress,
    })
    .instruction();
}

/**
 * Update c_fac for a crunch model pool
 */
export async function updateCFacInstruction(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  crunchAddress: PublicKey,
  cFac: bigint,
  signer: PublicKey
): Promise<TransactionInstruction> {
  const coordinatorAddress = getCoordinatorAddress(signer);
  const crunchModelPoolAddress = getCrunchModelPoolAddress(crunchAddress);

  return await coordinatorPoolProgram.methods
    .updateModelPoolCFac(new BN(cFac.toString()))
    .accountsPartial({
      payer: signer,
      coordinator: coordinatorAddress,
      crunch: crunchAddress,
      crunchModelPool: crunchModelPoolAddress,
    })
    .instruction();
}

/**
 * Update mm_fac for a crunch model pool
 */
export async function updateMmFacInstruction(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  crunchAddress: PublicKey,
  mmFac: bigint,
  signer: PublicKey
): Promise<TransactionInstruction> {
  const coordinatorAddress = getCoordinatorAddress(signer);
  const crunchModelPoolAddress = getCrunchModelPoolAddress(crunchAddress);

  return await coordinatorPoolProgram.methods
    .updateModelPoolMmFac(new BN(mmFac.toString()))
    .accountsPartial({
      payer: signer,
      coordinator: coordinatorAddress,
      crunch: crunchAddress,
      crunchModelPool: crunchModelPoolAddress,
    })
    .instruction();
}

/**
 * Advance crunch model pool epoch with performance data
 */
export async function crunchModelAdvanceInstruction(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  crunchAddress: PublicKey,
  modelInputs: CruncherModelAdvanceRequest[],
  shardAddresses: PublicKey[],
  signer: PublicKey
): Promise<TransactionInstruction> {
  const crunchModelPoolAddress = getCrunchModelPoolAddress(crunchAddress);

  // Get the pool to find last_updated_epoch
  const pool = await coordinatorPoolProgram.account.crunchModelPool.fetch(crunchModelPoolAddress);
  const epoch = pool.lastUpdatedEpoch;

  const crunchModelRewardsAddress = getCrunchModelRewardsAddress(
    crunchAddress,
    BigInt(epoch.toString())
  );

  // Convert model inputs to the format expected by the program
  const programInputs = modelInputs.map((input) => ({
    model: input.model,
    modelShardIndex: input.modelShardIndex,
    corr: new BN(input.corr.toString()),
    mmc: new BN(input.mmc.toString()),
  }));

  return await coordinatorPoolProgram.methods
    .crunchModelAdvance(programInputs)
    .accountsPartial({
      coordinator: signer,
      crunch: crunchAddress,
      crunchModelPool: crunchModelPoolAddress,
      crunchModelRewards: crunchModelRewardsAddress,
      systemProgram: SystemProgram.programId,
    })
    .remainingAccounts(
      shardAddresses.map((addr) => ({
        pubkey: addr,
        isSigner: false,
        isWritable: true,
      }))
    )
    .instruction();
}

/**
 * Stake tokens on a model
 */
export async function stakeOnModelInstruction(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  stakingProgram: Program<Staking>,
  crunchAddress: PublicKey,
  modelAddress: PublicKey,
  modelShardIndex: number,
  amount: bigint,
  signer: PublicKey
): Promise<TransactionInstruction> {
  const crunchModelPoolAddress = getCrunchModelPoolAddress(crunchAddress);
  const shardAddress = getCrunchModelShardAddress(crunchModelPoolAddress, modelShardIndex);
  const cruncherAddress = getCruncherAddress(signer);

  const poolConfigPDA = await getCoordinatorPoolConfigPDA(coordinatorPoolProgram);

  // Staking program PDAs
  const [stakingConfigAddress] = PublicKey.findProgramAddressSync(
    [Buffer.from(STAKING_CONFIG_SEED)],
    stakingProgram.programId
  );
  const [stakeAccountAddress] = PublicKey.findProgramAddressSync(
    [Buffer.from(STAKING_ACCOUNT_SEED), signer.toBuffer()],
    stakingProgram.programId
  );
  const [depositAddress] = PublicKey.findProgramAddressSync(
    [Buffer.from(DEPOSIT_SEED), signer.toBuffer()],
    stakingProgram.programId
  );
  const stakePositionsAddress = await PublicKey.createWithSeed(
    signer,
    STAKING_POSITIONS_SEED,
    stakingProgram.programId
  );

  const modelClaimRecordAddress = getCrunchModelClaimRecordAddress(crunchAddress, cruncherAddress);

  return await coordinatorPoolProgram.methods
    .stakeOnModel(modelShardIndex, new BN(amount.toString()))
    .accountsPartial({
      signer: signer,
      crunch: crunchAddress,
      cruncher: cruncherAddress,
      model: modelAddress,
      crunchModelPool: crunchModelPoolAddress,
      crunchModelShard: shardAddress,
      poolConfig: poolConfigPDA,
      configAccount: stakingConfigAddress,
      modelRewardsClaimRecord: modelClaimRecordAddress,
      stakePositions: stakePositionsAddress,
      stakeAccount: stakeAccountAddress,
      stakeAccountCustody: depositAddress,
      stakingProgram: stakingProgram.programId,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

/**
 * Claim model rewards
 */
export async function claimModelRewardsInstruction(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  stakingProgram: Program<Staking>,
  crunchAddress: PublicKey,
  signer: PublicKey
): Promise<TransactionInstruction> {
  const cruncherAddress = getCruncherAddress(signer);
  const modelClaimRecordAddress = getCrunchModelClaimRecordAddress(crunchAddress, cruncherAddress);
  const payoutClaimRecordAddress = getPayoutClaimRecordAddress(crunchAddress, cruncherAddress);

  // Get the claim record to find last_epoch
  const claimRecord = await coordinatorPoolProgram.account.crunchModelRewardsClaimRecord.fetch(
    modelClaimRecordAddress
  );
  const epoch = claimRecord.lastEpoch;

  const crunchModelRewardsAddress = getCrunchModelRewardsAddress(
    crunchAddress,
    BigInt(epoch.toString())
  );

  const poolConfigPDA = await getCoordinatorPoolConfigPDA(coordinatorPoolProgram);
  const poolConfig = await getCoordinatorPoolConfig(coordinatorPoolProgram);

  // Staking program PDAs
  const [stakingConfigAddress] = PublicKey.findProgramAddressSync(
    [Buffer.from(STAKING_CONFIG_SEED)],
    stakingProgram.programId
  );
  const [stakeAccountAddress] = PublicKey.findProgramAddressSync(
    [Buffer.from(STAKING_ACCOUNT_SEED), signer.toBuffer()],
    stakingProgram.programId
  );
  const [depositAddress] = PublicKey.findProgramAddressSync(
    [Buffer.from(DEPOSIT_SEED), signer.toBuffer()],
    stakingProgram.programId
  );
  const [depositAuthorityAddress] = PublicKey.findProgramAddressSync(
    [Buffer.from(DEPOSIT_AUTHORITY_SEED), stakeAccountAddress.toBuffer()],
    stakingProgram.programId
  );
  const stakePositionsAddress = await PublicKey.createWithSeed(
    signer,
    STAKING_POSITIONS_SEED,
    stakingProgram.programId
  );

  // Pool reward custody (ATA)
  const poolRewardCustody = getAssociatedTokenAddressSync(
    poolConfig.crnchMint,
    poolConfigPDA,
    true
  );

  return await coordinatorPoolProgram.methods
    .claimModelRewards()
    .accountsPartial({
      signer: signer,
      crunch: crunchAddress,
      cruncher: cruncherAddress,
      crunchModelRewards: crunchModelRewardsAddress,
      modelRewardsClaimRecord: modelClaimRecordAddress,
      payoutClaimRecord: payoutClaimRecordAddress,
      poolConfig: poolConfigPDA,
      poolRewardCustody: poolRewardCustody,
      stakingConfig: stakingConfigAddress,
      stakeAccount: stakeAccountAddress,
      stakePositions: stakePositionsAddress,
      stakeAccountOwner: signer,
      depositAuthority: depositAuthorityAddress,
      depositCustody: depositAddress,
      slashCustody: poolConfig.slashCustody,
      stakingProgram: stakingProgram.programId,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

/**
 * Get crunch model pool data
 */
export async function getCrunchModelPool(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  crunchAddress: PublicKey
) {
  const crunchModelPoolAddress = getCrunchModelPoolAddress(crunchAddress);
  return await coordinatorPoolProgram.account.crunchModelPool.fetch(crunchModelPoolAddress);
}

/**
 * Get crunch model shard data
 */
export async function getCrunchModelShard(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  crunchAddress: PublicKey,
  shardIndex: number
) {
  const crunchModelPoolAddress = getCrunchModelPoolAddress(crunchAddress);
  const shardAddress = getCrunchModelShardAddress(crunchModelPoolAddress, shardIndex);
  return await coordinatorPoolProgram.account.crunchModelShard.fetch(shardAddress);
}

/**
 * Get crunch model rewards for an epoch
 */
export async function getCrunchModelRewards(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  crunchAddress: PublicKey,
  epoch: bigint
) {
  const rewardsAddress = getCrunchModelRewardsAddress(crunchAddress, epoch);
  return await coordinatorPoolProgram.account.crunchModelRewards.fetch(rewardsAddress);
}

/**
 * Get model rewards claim record
 */
export async function getModelRewardsClaimRecord(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  crunchAddress: PublicKey,
  walletAddress: PublicKey
) {
  const cruncherAddress = getCruncherAddress(walletAddress);
  const claimRecordAddress = getCrunchModelClaimRecordAddress(crunchAddress, cruncherAddress);
  return await coordinatorPoolProgram.account.crunchModelRewardsClaimRecord.fetch(
    claimRecordAddress
  );
}

/**
 * Unstake tokens from a model
 */
export async function unstakeOnModelInstruction(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  stakingProgram: Program<Staking>,
  crunchAddress: PublicKey,
  modelAddress: PublicKey,
  modelShardIndex: number,
  positionIndex: number,
  amount: bigint,
  signer: PublicKey
): Promise<TransactionInstruction> {
  const crunchModelPoolAddress = getCrunchModelPoolAddress(crunchAddress);
  const shardAddress = getCrunchModelShardAddress(crunchModelPoolAddress, modelShardIndex);
  const cruncherAddress = getCruncherAddress(signer);

  const poolConfigPDA = await getCoordinatorPoolConfigPDA(coordinatorPoolProgram);

  // Staking program PDAs
  const [stakingConfigAddress] = PublicKey.findProgramAddressSync(
    [Buffer.from(STAKING_CONFIG_SEED)],
    stakingProgram.programId
  );
  const [stakeAccountAddress] = PublicKey.findProgramAddressSync(
    [Buffer.from(STAKING_ACCOUNT_SEED), signer.toBuffer()],
    stakingProgram.programId
  );
  const stakePositionsAddress = await PublicKey.createWithSeed(
    signer,
    STAKING_POSITIONS_SEED,
    stakingProgram.programId
  );

  return await coordinatorPoolProgram.methods
    .unstakeOnModel(positionIndex, modelShardIndex, new BN(amount.toString()))
    .accountsPartial({
      signer: signer,
      crunch: crunchAddress,
      cruncher: cruncherAddress,
      model: modelAddress,
      crunchModelPool: crunchModelPoolAddress,
      crunchModelShard: shardAddress,
      poolConfig: poolConfigPDA,
      configAccount: stakingConfigAddress,
      stakePositions: stakePositionsAddress,
      stakeAccount: stakeAccountAddress,
      stakingProgram: stakingProgram.programId,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}
