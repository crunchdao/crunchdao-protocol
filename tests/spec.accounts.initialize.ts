import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program, BN } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import {
  log,
  requestAirdrop,
  waitForConfirmation,
  getNetworkConstants,
  COORDINATOR_POOL_CONFIG,
  createStakingConfig,
  initializeCoordinatorPool,
  getCoordinatorPoolConfigPDA,
  createRewardCustodyAccount,
} from "@crunchdao/sdk";

import { CoordinatorPool, CoordinatorPoolIDL, Staking } from "@crunchdao/programs";
import type { IdlAccounts } from "@coral-xyz/anchor";
import { loadKeypair } from "@crunchdao/shared-cli";
import { getSeasonsAddress } from "./spec.utils";

type StakingConfig = IdlAccounts<Staking>["stakingConfig"];

// Common constants
export const { CRNCH_TOKEN } = getNetworkConstants("localnet");
export const CRUNCH_GOVERNANCE_REALM = new PublicKey("8ZsD6w5r7mHkR3w2d8bF7yV4v1vU6d8Z1z5X9yV3J7oK");
export const COORDINATOR_POOL_PROGRAM_ID = new PublicKey(CoordinatorPoolIDL.address);
export const COORDINATOR_POOL_CONFIG_PDA = PublicKey.findProgramAddressSync(
  [Buffer.from(COORDINATOR_POOL_CONFIG)],
  COORDINATOR_POOL_PROGRAM_ID
)[0];

// Common keypairs
export const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
export const REWARD_AUTHORITY_KEYPAIR = loadKeypair("./accounts/foundation_wallet.json");
export const STAKING_ADMIN_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
export const COORDINATOR_KEYPAIR = loadKeypair("./accounts/staking_coordinator.json");
export const COORDINATOR_2_KEYPAIR = loadKeypair("./accounts/user.json");
export const USER_KEYPAIR = loadKeypair("./accounts/user.json");

/**
 * Request airdrops for all test accounts
 */
export async function requestTestAccountAirdrops(connection: Connection): Promise<void> {
  await Promise.all([
    requestAirdrop(connection, REWARD_AUTHORITY_KEYPAIR.publicKey, 19),
    requestAirdrop(connection, STAKING_ADMIN_KEYPAIR.publicKey, 1),
    requestAirdrop(connection, COORDINATOR_KEYPAIR.publicKey, 1),
    requestAirdrop(connection, USER_KEYPAIR.publicKey, 1),
  ]);
}

/**
 * Initialize staking config with standard test configuration
 */
export async function initializeStakingConfig(
  stakingProgram: Program<Staking>,
  authority: Keypair = STAKING_ADMIN_KEYPAIR
): Promise<void> {
  const config: StakingConfig = {
    bump: 255,
    crnchMint: CRNCH_TOKEN,
    stakingAdminAuthority: authority.publicKey,
    poolAuthority: COORDINATOR_POOL_CONFIG_PDA,
    crnchGovernanceRealm: CRUNCH_GOVERNANCE_REALM,
  };

  try {
    const tx = await createStakingConfig(stakingProgram, authority, config);
    log.info("Initialized staking config", tx);
  } catch (error) {
    log.debug("Staking config may already be initialized:", error);
  }
}

/**
 * Initialize coordinator pool with standard test configuration
 */
export async function initializeCoordinatorPoolIfNeeded(
  poolProgram: Program<CoordinatorPool>,
  rewardAuthority: Keypair = REWARD_AUTHORITY_KEYPAIR,
  y: BN = new BN(10000)
): Promise<void> {
  const poolConfigPDA = await getCoordinatorPoolConfigPDA(poolProgram);
  const poolConfig = await poolProgram.account.coordinatorPoolConfig.fetchNullable(poolConfigPDA);

  if (!poolConfig) {
    log.info("Initializing coordinator pool");
    const tx = await initializeCoordinatorPool(poolProgram, rewardAuthority.publicKey, y);
    await waitForConfirmation(tx, poolProgram.provider.connection);
    log.info("Initialized coordinator pool successfully");
  } else {
    log.info("Coordinator pool already initialized with authority:", poolConfig.rewardProgramAuthority.toString());
  }

  // Create reward custody account if needed
  try {
    const signature = await createRewardCustodyAccount(poolProgram);
    if (signature) {
      log.info("Created reward custody account:", signature);
    } else {
      log.debug("Reward custody account already exists");
    }
  } catch (error) {
    log.debug("Error creating reward custody account (may already exist):", error);
  }
}

/**
 * Initialize seasons account
 */
export async function initializeSeasons(
  poolProgram: Program<CoordinatorPool>,
  seasonsAddress?: PublicKey
): Promise<void> {
  if (!seasonsAddress) {
    seasonsAddress = getSeasonsAddress();
  }

  try {
    const tx = await poolProgram.methods.initialiseSeasons().rpc();
    await waitForConfirmation(tx, poolProgram.provider.connection);
    log.info("Initialized seasons account, tx:", tx);

    // Verify initialization
    const seasonsAccount = await poolProgram.account.seasons.fetch(seasonsAddress);
    log.info("Seasons account initialized successfully:", seasonsAccount);
  } catch (error) {
    log.error("Error initializing seasons account:", error);
    throw error;
  }
}

/**
 * Create a season
 */
export async function createSeason(
  poolProgram: Program<CoordinatorPool>,
  startEpoch: BN,
  endEpoch: BN,
  epochEmission: BN
): Promise<string> {
  const tx = await poolProgram.methods.createSeason(startEpoch, endEpoch, epochEmission).rpc();
  await waitForConfirmation(tx, poolProgram.provider.connection);
  log.info("Created season, tx:", tx);
  return tx;
}

/**
 * Create the standard initial season used in tests
 * Creates a season from epoch 100 to 200 with 1M emission per epoch
 */
export async function createInitialSeason(
  poolProgram: Program<CoordinatorPool>
): Promise<string> {
  const startEpoch = new BN(100);
  const endEpoch = new BN(200);
  const epochEmission = new BN(1000000);

  return await createSeason(poolProgram, startEpoch, endEpoch, epochEmission);
}

/**
 * Initialize all test accounts with standard configuration
 * This is a convenience function that sets up everything needed for most tests
 */
export async function initializeTestAccounts(params: {
  stakingProgram: Program<Staking>;
  poolProgram: Program<CoordinatorPool>;
  provider: AnchorProvider;
  initializeStaking?: boolean;
  initializePool?: boolean;
  initializeSeasons?: boolean;
}): Promise<void> {
  const {
    stakingProgram,
    poolProgram,
    provider,
    initializeStaking = true,
    initializePool = true,
    initializeSeasons: shouldInitializeSeasons = true,
  } = params;

  // Request airdrops
  await requestTestAccountAirdrops(provider.connection);

  // Initialize staking config
  if (initializeStaking) {
    await initializeStakingConfig(stakingProgram);
  }

  // Initialize coordinator pool
  if (initializePool) {
    await initializeCoordinatorPoolIfNeeded(poolProgram);
  }

  // Initialize seasons
  if (shouldInitializeSeasons) {
    try {
      await initializeSeasons(poolProgram);
    } catch (error) {
      log.debug("Seasons may already be initialized:", error);
    }
  }
}
