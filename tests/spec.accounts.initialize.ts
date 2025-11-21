import { AnchorProvider, Program, BN } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import {
  log,
  setLevel,
  requestAirdrop,
  waitForConfirmation,
  getNetworkConstants,
  COORDINATOR_POOL_CONFIG,
  createStakingConfig,
  initializeCoordinatorPool,
  getCoordinatorPoolConfigPDA,
  createRewardCustodyAccount,
  getStakingConfigPDA,
} from "@crunchdao/sdk";

import { CoordinatorPool, CoordinatorPoolIDL, Staking } from "@crunchdao/programs";
import type { IdlAccounts } from "@coral-xyz/anchor";
import { loadKeypair } from "@crunchdao/shared-cli";
import { getSeasonsAddress } from "./spec.utils";

setLevel("debug");

type StakingConfig = IdlAccounts<Staking>["stakingConfig"];

// Common constants
export const { CRNCH_TOKEN } = getNetworkConstants("localnet");
export const CRUNCH_GOVERNANCE_REALM = new PublicKey(
  "8ZsD6w5r7mHkR3w2d8bF7yV4v1vU6d8Z1z5X9yV3J7oK"
);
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
  const stakingConfigPDA = await getStakingConfigPDA(stakingProgram);
  const existingConfig = await stakingProgram.account.stakingConfig.fetchNullable(stakingConfigPDA);

  if (existingConfig) {
    console.log(
      "Staking config already initialized with admin:",
      existingConfig.stakingAdminAuthority.toString()
    );
    return;
  }

  const config: StakingConfig = {
    bump: 255,
    crnchMint: CRNCH_TOKEN,
    stakingAdminAuthority: authority.publicKey,
    proposedStakingAdminAuthority: null,
    poolAuthority: COORDINATOR_POOL_CONFIG_PDA,
    crnchGovernanceRealm: CRUNCH_GOVERNANCE_REALM,
  };

  const tx = await createStakingConfig(stakingProgram, authority, config);
  console.log("Initialized staking config", tx);
}

/**
 * Initialize coordinator pool with standard test configuration
 */
export async function initializeCoordinatorPoolIfNeeded(
  poolProgram: Program<CoordinatorPool>,
  rewardAuthority: Keypair = REWARD_AUTHORITY_KEYPAIR,
  y: BN = new BN(10000),
  coordinatorMinActivationAmount: BN = new BN(2_000_000) // 2 CRNCH (6 decimals in test mint)
): Promise<void> {
  const poolConfigPDA = await getCoordinatorPoolConfigPDA(poolProgram);
  const poolConfig = await poolProgram.account.coordinatorPoolConfig.fetchNullable(poolConfigPDA);

  if (!poolConfig) {
    try {
      const tx = await initializeCoordinatorPool(
        poolProgram,
        rewardAuthority.publicKey,
        y,
        coordinatorMinActivationAmount
      );
      await waitForConfirmation(tx, poolProgram.provider.connection);
      console.log("Initialized coordinator pool", tx);
    } catch (e) {
      console.error(
        "Error initializing coordinator pool with wallet:",
        poolProgram.provider.wallet.publicKey.toBase58(),
        e
      );
      throw e;
    }
    console.log("Initialized coordinator pool successfully");
  } else {
    console.log(
      "Coordinator pool already initialized with authority:",
      poolConfig.rewardProgramAuthority.toString()
    );
  }

  // Create reward custody account if needed
  const signature = await createRewardCustodyAccount(poolProgram);
  if (signature) {
    console.log("Created reward custody account:", signature);
  } else {
    console.log("Reward custody account already exists");
  }
}

type SeasonsAccount = IdlAccounts<CoordinatorPool>["seasons"];

/**
 * Initialize seasons account
 * Returns the seasons account (either existing or newly created)
 */
export async function initializeSeasons(
  poolProgram: Program<CoordinatorPool>
): Promise<SeasonsAccount> {
  const seasonsAddress = getSeasonsAddress();

  const existingSeasons = await poolProgram.account.seasons.fetchNullable(seasonsAddress);

  if (existingSeasons) {
    console.log("Seasons account already initialized");
    return existingSeasons;
  }

  const tx = await poolProgram.methods.initialiseSeasons().rpc();
  await waitForConfirmation(tx, poolProgram.provider.connection);
  console.log("Initialized seasons account, tx:", tx);

  // Verify initialization
  const seasonsAccount = await poolProgram.account.seasons.fetch(seasonsAddress);
  console.log("Seasons account initialized successfully:", seasonsAccount);

  return seasonsAccount;
}

/**
 * Create the standard initial season used in tests
 *
 * @param poolProgram - The coordinator pool program
 * @param startEpochParam - Optional start epoch. If not provided, uses current epoch + 1
 * @param endEpochParam - Optional end epoch. If not provided, uses start epoch + 100
 * @param epochEmissionParam - Optional epoch emission. Defaults to 1M
 */
export async function createSeason(
  poolProgram: Program<CoordinatorPool>,
  startEpochParam?: BN,
  endEpochParam?: BN,
  epochEmissionParam?: BN
): Promise<string> {
  let startEpoch: BN;
  let endEpoch: BN;
  const epochEmission = epochEmissionParam || new BN(1000000);

  if (startEpochParam && endEpochParam) {
    // Use provided values (for tests that expect specific epochs)
    startEpoch = startEpochParam;
    endEpoch = endEpochParam;
  } else {
    // Get the current epoch from the pool data and calculate dynamic values
    const configPDA = await getCoordinatorPoolConfigPDA(poolProgram);
    const config = await poolProgram.account.coordinatorPoolConfig.fetch(configPDA);
    const poolData = await poolProgram.account.coordinatorPoolData.fetch(
      config.coordinatorPoolData
    );

    // Start the season from the current epoch + 1 (so advanceEpoch will move into the season)
    // and run for 100 epochs
    const currentEpoch = poolData.lastUpdatedEpoch;
    startEpoch = new BN(currentEpoch.toString()).add(new BN(1));
    endEpoch = new BN(currentEpoch.toString()).add(new BN(100));
  }

  console.log(`Creating season from epoch ${startEpoch.toString()} to ${endEpoch.toString()}`);
  const tx = await poolProgram.methods.createSeason(startEpoch, endEpoch, epochEmission).rpc();
  await waitForConfirmation(tx, poolProgram.provider.connection);
  console.log("Created season, tx:", tx);
  return tx;
}

/**
 * Lock the initial season (index 0) with the first two coordinators in the pool
 * This makes the season "active" so advance_epoch can work
 */
export async function lockInitialSeason(
  poolProgram: Program<CoordinatorPool>,
  coordinatorIndices: BN[] = [new BN(0), new BN(1)]
): Promise<string> {
  const seasonIndex = 0;
  const seasonsAccount = await poolProgram.account.seasons.fetch(getSeasonsAddress());

  if (seasonsAccount.seasons.length === 0) {
    throw new Error("No seasons available to lock");
  }

  if (seasonsAccount.seasons[seasonIndex].coordinators.length > 0) {
    console.log("Initial season already locked");
    return "already_locked";
  }

  const tx = await poolProgram.methods.lockSeason(new BN(seasonIndex), coordinatorIndices).rpc();

  await waitForConfirmation(tx, poolProgram.provider.connection);
  console.log("Locked initial season with coordinators, tx:", tx);

  return tx;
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

  console.log("Initializing test accounts...");
  // Request airdrops
  await requestTestAccountAirdrops(provider.connection);

  // Initialize staking config
  if (initializeStaking) {
    console.log("Initializing staking config...");
    await initializeStakingConfig(stakingProgram);
  }

  // Initialize coordinator pool
  if (initializePool) {
    console.log("Initializing coordinator pool...");
    await initializeCoordinatorPoolIfNeeded(poolProgram);
  }

  // Initialize seasons
  if (shouldInitializeSeasons) {
    console.log("Initializing seasons...");
    await initializeSeasons(poolProgram);
  }
}
