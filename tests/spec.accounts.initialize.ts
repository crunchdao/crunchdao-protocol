import { AnchorProvider, Program, BN } from "@coral-xyz/anchor";
import * as anchor from "@coral-xyz/anchor";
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
  addCoordinatorToPoolData,
  StakingClient,
  CoordinatorPoolConfigOptions,
  CoordinatorConfig,
  advanceEpoch,
  registerCoordinator,
  approveCoordinator,
} from "@crunchdao/sdk";

import { CoordinatorPool, CoordinatorPoolIDL, Staking } from "@crunchdao/programs";
import type { IdlAccounts } from "@coral-xyz/anchor";
import { loadKeypair } from "@crunchdao/shared-cli";
import { getSeasonsAddress } from "@crunchdao/sdk";
import {
  convert_to_smallest_crunch_unit,
  setupCoordinatorPoolProgram,
  setupProgram,
} from "./spec.utils";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

setLevel("warn");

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
export const COORDINATOR_STAKING_KEYPAIR = loadKeypair("./accounts/coordinator-staking.json");
export const COORDINATOR_2_KEYPAIR = loadKeypair("./accounts/user.json");
export const USER_KEYPAIR = loadKeypair("./accounts/user.json");

/**
 * Request airdrops for all test accounts
 */
export async function requestTestAccountAirdrops(connection: Connection): Promise<void> {
  await Promise.all([
    requestAirdrop(connection, REWARD_AUTHORITY_KEYPAIR.publicKey, 1000),
    requestAirdrop(connection, STAKING_ADMIN_KEYPAIR.publicKey, 1),
    requestAirdrop(connection, COORDINATOR_KEYPAIR.publicKey, 1000),
    requestAirdrop(connection, USER_KEYPAIR.publicKey, 1),
  ]);
}

async function mintTokenTo(
  connection: AnchorProvider["connection"],
  keypair: Keypair,
  mint: PublicKey,
  amount: number
) {
  // 1. Get or create the recipient's token account (ATA)
  const recipientTokenAccount = await getOrCreateAssociatedTokenAccount(
    connection,
    keypair,
    mint,
    keypair.publicKey
  );

  // 2. Mint tokens
  await mintTo(
    connection,
    keypair,
    mint,
    recipientTokenAccount.address,
    AUTHORITY_KEYPAIR, // authority of the mint
    amount * 10 ** 6
  );
}

export async function mintCrnchTo(
  connection: AnchorProvider["connection"],
  keypair: Keypair,
  stakingConfig: StakingConfig,
  amount: number
) {
  await mintTokenTo(connection, keypair, stakingConfig.crnchMint, amount);
}

export async function mintUSDCTo(
  connection: AnchorProvider["connection"],
  keypair: Keypair,
  coordinatorConfig: CoordinatorConfig,
  amount: number
) {
  await mintTokenTo(connection, keypair, coordinatorConfig.usdcMint, amount);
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
    log.debug(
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
  log.debug("Initialized staking config", tx);
}

/**
 * Initialize coordinator pool with standard test configuration
 */
export async function initializeCoordinatorPoolIfNeeded(
  poolProgram: Program<CoordinatorPool>,
  coordinatorPoolConfigOptions?: CoordinatorPoolConfigOptions
): Promise<void> {
  const poolConfigPDA = await getCoordinatorPoolConfigPDA(poolProgram);
  const poolConfig = await poolProgram.account.coordinatorPoolConfig.fetchNullable(poolConfigPDA);

  if (!poolConfig) {
    try {
      // Create slash custody ATA (owned by reward_program_authority) before initializing the pool
      // The slash custody must exist before calling initializePool
      const rewardAuthority =
        coordinatorPoolConfigOptions?.rewardAuthority || REWARD_AUTHORITY_KEYPAIR.publicKey;

      const slashCustodyATA = await getOrCreateAssociatedTokenAccount(
        poolProgram.provider.connection,
        REWARD_AUTHORITY_KEYPAIR,
        CRNCH_TOKEN,
        rewardAuthority,
        false,
        undefined,
        undefined,
        TOKEN_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID
      );
      log.debug("Slash custody ATA created or already exists for:", rewardAuthority.toBase58());

      coordinatorPoolConfigOptions = coordinatorPoolConfigOptions || {
        rewardAuthority: REWARD_AUTHORITY_KEYPAIR.publicKey,
        base_emission: new BN(1000000),
        coordinatorMinActivationSelfstake: new BN(1),
        coordinatorMinActiveStake: new BN(1),
        coordinatorMaxEffectiveStake: new BN(1000000),
        coordinatorFundPct: new BN(50),
        stakerFundPct: new BN(50),
        slashCustody: slashCustodyATA.address,
      };
      log.info("Initializing coordinator pool");
      const tx = await initializeCoordinatorPool(poolProgram, coordinatorPoolConfigOptions);
      await waitForConfirmation(tx, poolProgram.provider.connection);
      log.info("Initialized coordinator pool successfully");
    } catch (e) {
      console.error(
        "Error initializing coordinator pool with wallet:",
        poolProgram.provider.wallet.publicKey.toBase58(),
        e
      );
      throw e;
    }
  } else {
    log.debug(
      "Coordinator pool already initialized with authority:",
      poolConfig.rewardProgramAuthority.toString()
    );
  }

  // Create reward custody account if needed
  const signature = await createRewardCustodyAccount(poolProgram);
  if (signature) {
    log.debug("Created reward custody account:", signature);
  } else {
    log.debug("Reward custody account already exists");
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
    log.debug("Seasons account already initialized");
    return existingSeasons;
  }

  const tx = await poolProgram.methods.initialiseSeasons().rpc();
  await waitForConfirmation(tx, poolProgram.provider.connection);
  log.debug("Initialized seasons account, tx:", tx);

  // Verify initialization
  const seasonsAccount = await poolProgram.account.seasons.fetch(seasonsAddress);
  log.debug("Seasons account initialized successfully:", seasonsAccount);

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

  log.debug(`Creating season from epoch ${startEpoch.toString()} to ${endEpoch.toString()}`);
  const tx = await poolProgram.methods.createSeason(startEpoch, endEpoch, epochEmission).rpc();
  await waitForConfirmation(tx, poolProgram.provider.connection);
  log.debug("Created season, tx:", tx);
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
    log.debug("Initial season already locked");
    return "already_locked";
  }

  const tx = await poolProgram.methods.lockSeason(new BN(seasonIndex), coordinatorIndices).rpc();

  await waitForConfirmation(tx, poolProgram.provider.connection);
  log.debug("Locked initial season with coordinators, tx:", tx);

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

  log.debug("Initializing test accounts...");
  // Request airdrops
  await requestTestAccountAirdrops(provider.connection);

  // Initialize staking config
  if (initializeStaking) {
    log.debug("Initializing staking config...");
    await initializeStakingConfig(stakingProgram);
  }

  // Initialize coordinator pool
  if (initializePool) {
    log.debug("Initializing coordinator pool...");
    await initializeCoordinatorPoolIfNeeded(poolProgram);
  }

  // Initialize seasons
  if (shouldInitializeSeasons) {
    log.debug("Initializing seasons...");
    await initializeSeasons(poolProgram);
  }
}

export async function preparePoolForCoordinator(coordinatorKeypair: Keypair): Promise<void> {
  try {
    let coordinatorProgram_1 = await setupProgram(coordinatorKeypair);
    await registerCoordinator(coordinatorProgram_1, "coordinator_staking");
  } catch (error: any) {
    // Coordinator might already be registered, which is fine
    if (!error.message?.includes("already exists")) {
      throw error;
    }
  }

  let coordinatorProgram_2 = await setupProgram(AUTHORITY_KEYPAIR);
  await approveCoordinator(coordinatorProgram_2, coordinatorKeypair.publicKey);

  const poolProgram = await setupCoordinatorPoolProgram(AUTHORITY_KEYPAIR);

  await addCoordinatorToPoolData(poolProgram, coordinatorKeypair.publicKey);

  const wallet = new anchor.Wallet(coordinatorKeypair);
  const connection = poolProgram.provider.connection;
  const stakingClient = new StakingClient({
    connection,
    wallet,
  });

  //need to advance before we can stake now
  try {
    await advanceEpoch(poolProgram);
  } catch {
    //assume we advanced already and just continue
  }

  const amountToDelegate = await convert_to_smallest_crunch_unit(connection, 4);
  const amountToDeposit = await convert_to_smallest_crunch_unit(connection, 5);
  //first deposit to create stake account, positions account etc
  const tx = await stakingClient.depositAmount(amountToDeposit);
  await waitForConfirmation(tx, connection);
  try {
    const stakeTx = await stakingClient.stakeToCoordinator(
      coordinatorKeypair.publicKey,
      amountToDelegate
    );
    await waitForConfirmation(stakeTx, connection);
  } catch (e) {
    console.error("Error staking to coordinator:", e);
    throw e;
  }
}
