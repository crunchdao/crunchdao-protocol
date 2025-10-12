import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program, Wallet } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import {
  log,
  requestAirdrop,
  waitForConfirmation,
  addCoordinatorToPoolData,
  getCoordinatorPoolConfig,
  SEASONS_SEED,
  initializeCoordinatorPool,
  createStakingConfig,
  getNetworkConstants,
  COORDINATOR_POOL_CONFIG,
} from "@crunchdao/sdk";

import { CoordinatorPool, CoordinatorPoolIDL, Staking, StakingIDL } from "@crunchdao/programs";
import { IdlAccounts } from "@coral-xyz/anchor";

type StakingConfig = IdlAccounts<Staking>["stakingConfig"];
import { loadKeypair } from "@crunchdao/shared-cli";

import { setupCoordinatorPoolProgram } from "./spec.utils";

// Season instructions check pool_config.reward_program_authority (foundation_wallet)
// But addCoordinator checks staking_admin_authority (deploy-keypair)
// So we need both keypairs
const REWARD_AUTHORITY_KEYPAIR = loadKeypair("./accounts/foundation_wallet.json"); // For season operations
const STAKING_ADMIN_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json"); // For add coordinator
const COORDINATOR_KEYPAIR = loadKeypair("./accounts/staking_coordinator.json");
const COORDINATOR_2_KEYPAIR = loadKeypair("./accounts/user.json");

const { CRNCH_TOKEN } = getNetworkConstants("localnet");
const CRUNCH_GOVERNANCE_REALM = new PublicKey("8ZsD6w5r7mHkR3w2d8bF7yV4v1vU6d8Z1z5X9yV3J7oK");
const COORDINATOR_POOL_PROGRAM_ID = new PublicKey(CoordinatorPoolIDL.address);
const COORDINATOR_POOL_CONFIG_PDA = PublicKey.findProgramAddressSync(
  [Buffer.from(COORDINATOR_POOL_CONFIG)],
  COORDINATOR_POOL_PROGRAM_ID
)[0];

// Helper to derive Seasons PDA
const getSeasonsAddress = () => {
  const [seasonsPda] = PublicKey.findProgramAddressSync(
    [Buffer.from(SEASONS_SEED)],
    COORDINATOR_POOL_PROGRAM_ID
  );
  return seasonsPda;
};

describe("Seasons Management", () => {
  let poolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let rewardAuthorityProgram: Program<CoordinatorPool>; // For season operations
  let stakingAdminProgram: Program<CoordinatorPool>; // For add coordinator
  let seasonsAddress: PublicKey;
  let poolConfigPDA: PublicKey;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    stakingProgram = new Program<Staking>(StakingIDL, provider);
    poolProgram = await setupCoordinatorPoolProgram(COORDINATOR_KEYPAIR);
    rewardAuthorityProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);
    stakingAdminProgram = await setupCoordinatorPoolProgram(STAKING_ADMIN_KEYPAIR);
    seasonsAddress = getSeasonsAddress();
    poolConfigPDA = PublicKey.findProgramAddressSync(
      [Buffer.from("coordinator_pool_config")],
      COORDINATOR_POOL_PROGRAM_ID
    )[0];

    // Request airdrops for test accounts
    await requestAirdrop(provider.connection, REWARD_AUTHORITY_KEYPAIR.publicKey, 19);
    await requestAirdrop(provider.connection, STAKING_ADMIN_KEYPAIR.publicKey, 1);
    await requestAirdrop(provider.connection, COORDINATOR_KEYPAIR.publicKey, 1);
    await requestAirdrop(provider.connection, COORDINATOR_2_KEYPAIR.publicKey, 1);

    // Initialize staking config if not exists (required for season authority checks)
    try {
      const stakingConfig: StakingConfig = {
        bump: 255,
        crnchMint: CRNCH_TOKEN,
        stakingAdminAuthority: STAKING_ADMIN_KEYPAIR.publicKey,
        poolAuthority: COORDINATOR_POOL_CONFIG_PDA,
        crnchGovernanceRealm: CRUNCH_GOVERNANCE_REALM,
      };
      await createStakingConfig(stakingProgram, STAKING_ADMIN_KEYPAIR, stakingConfig);
      log.info("Initialized staking config");
    } catch (error) {
      log.debug("Staking config may already be initialized:", error);
    }

    // Initialize the coordinator pool (required for seasons)
    // Check if pool exists first
    const poolConfig = await rewardAuthorityProgram.account.coordinatorPoolConfig.fetchNullable(poolConfigPDA);

    if (!poolConfig) {
      log.info("Initializing coordinator pool for seasons tests");
      const rewardProgramAuthority = REWARD_AUTHORITY_KEYPAIR.publicKey;
      const y = new anchor.BN(10000); // 0.01% in basis points
      const tx = await initializeCoordinatorPool(rewardAuthorityProgram, rewardProgramAuthority, y);
      await waitForConfirmation(tx, provider.connection);
      log.info("Initialized coordinator pool successfully");
    } else {
      log.info("Coordinator pool already initialized with authority:", poolConfig.rewardProgramAuthority.toString());
      log.info("Note: reward_program_authority and staking_admin_authority are different authorities");
    }
  }, 60000);

  it("should initialize the seasons account", async () => {
    const tx = await rewardAuthorityProgram.methods
      .initialiseSeasons()
      .rpc();

    await waitForConfirmation(tx, provider.connection);

    log.info("Initialized seasons account, tx:", tx);

    // Fetch and verify the seasons account
    const seasonsAccount = await rewardAuthorityProgram.account.seasons.fetch(seasonsAddress);
    expect(seasonsAccount.seasons).toEqual([]);
    expect(seasonsAccount.bump).toBeGreaterThan(0);

    log.info("Seasons account initialized successfully:", seasonsAccount);
  }, 30000);

  it("should fail to initialize seasons account twice", async () => {
    await expect(async () => {
      await rewardAuthorityProgram.methods
        .initialiseSeasons()
        .rpc();
    }).rejects.toThrow();
  }, 30000);

  it("should fail to initialize seasons with wrong authority", async () => {
    await expect(async () => {
      await poolProgram.methods
        .initialiseSeasons()
        .rpc();
    }).rejects.toThrow();
  }, 30000);

  it("should create a new season", async () => {
    const startEpoch = new anchor.BN(100);
    const endEpoch = new anchor.BN(200);
    const epochEmission = new anchor.BN(1000000);

    const tx = await rewardAuthorityProgram.methods
      .createSeason(startEpoch, endEpoch, epochEmission)
      .rpc();

    await waitForConfirmation(tx, provider.connection);

    log.info("Created season, tx:", tx);

    // Fetch and verify the seasons account
    const seasonsAccount = await rewardAuthorityProgram.account.seasons.fetch(seasonsAddress);
    expect(seasonsAccount.seasons.length).toBe(1);

    const season = seasonsAccount.seasons[0];
    expect(season.startEpoch.toString()).toBe(startEpoch.toString());
    expect(season.endEpoch.toString()).toBe(endEpoch.toString());
    expect(season.epochEmission.toString()).toBe(epochEmission.toString());
    expect(season.coordinators).toEqual([]);

    log.info("Season created successfully:", season);
  }, 30000);

  it("should create multiple seasons", async () => {
    // Create season 2
    const tx2 = await rewardAuthorityProgram.methods
      .createSeason(new anchor.BN(200), new anchor.BN(300), new anchor.BN(2000000))
      .rpc();

    await waitForConfirmation(tx2, provider.connection);

    // Create season 3
    const tx3 = await rewardAuthorityProgram.methods
      .createSeason(new anchor.BN(300), new anchor.BN(400), new anchor.BN(3000000))
      .rpc();

    await waitForConfirmation(tx3, provider.connection);

    log.info("Created additional seasons, tx2:", tx2, "tx3:", tx3);

    // Fetch and verify the seasons account
    const seasonsAccount = await rewardAuthorityProgram.account.seasons.fetch(seasonsAddress);
    expect(seasonsAccount.seasons.length).toBe(3);

    log.info("Total seasons:", seasonsAccount.seasons.length);
  }, 30000);

  it("should fail to create season with invalid epoch range", async () => {
    const startEpoch = new anchor.BN(500);
    const endEpoch = new anchor.BN(400); // end < start

    await expect(async () => {
      await rewardAuthorityProgram.methods
        .createSeason(startEpoch, endEpoch, new anchor.BN(1000000))
        .rpc();
    }).rejects.toThrow("InvalidEpochRange");
  }, 30000);

  it("should fail to create overlapping season", async () => {
    // Try to create a season that overlaps with existing season (100-200)
    const startEpoch = new anchor.BN(150);
    const endEpoch = new anchor.BN(250);

    await expect(async () => {
      await rewardAuthorityProgram.methods
        .createSeason(startEpoch, endEpoch, new anchor.BN(1000000))
        .rpc();
    }).rejects.toThrow("SeasonOverlap");
  }, 30000);

  it("should fail to create season with wrong authority", async () => {
    await expect(async () => {
      await poolProgram.methods
        .createSeason(new anchor.BN(500), new anchor.BN(600), new anchor.BN(1000000))
        .rpc();
    }).rejects.toThrow("StakingAdminAuthorityRequired");
  }, 30000);

  it("should lock season with coordinators from the pool", async () => {
    const poolConfig = await getCoordinatorPoolConfig(rewardAuthorityProgram);

    // First, add coordinators to the pool if not already added
    const coordinatorPoolData = await rewardAuthorityProgram.account.coordinatorPoolData.fetch(
      poolConfig.coordinatorPoolData
    );

    // Add coordinators if they're not already in the pool
    const coordinatorExists = coordinatorPoolData.coordinators.some(
      (c) => c.toBase58() === COORDINATOR_KEYPAIR.publicKey.toBase58()
    );

    if (!coordinatorExists) {
      log.info("Adding coordinator to pool:", COORDINATOR_KEYPAIR.publicKey.toBase58());
      const addTx = await addCoordinatorToPoolData(
        stakingAdminProgram,
        COORDINATOR_KEYPAIR.publicKey
      );
      await waitForConfirmation(addTx, provider.connection);
    }

    // Add second coordinator
    const coordinator2Exists = coordinatorPoolData.coordinators.some(
      (c) => c.toBase58() === COORDINATOR_2_KEYPAIR.publicKey.toBase58()
    );

    if (!coordinator2Exists) {
      log.info("Adding second coordinator to pool:", COORDINATOR_2_KEYPAIR.publicKey.toBase58());
      const addTx2 = await addCoordinatorToPoolData(
        stakingAdminProgram,
        COORDINATOR_2_KEYPAIR.publicKey
      );
      await waitForConfirmation(addTx2, provider.connection);
    }

    // Now lock season 0 with the coordinators
    const seasonIndex = new anchor.BN(0);

    const tx = await rewardAuthorityProgram.methods
      .lockSeason(seasonIndex)
      .rpc();

    await waitForConfirmation(tx, provider.connection);

    log.info("Locked season with coordinators, tx:", tx);

    // Fetch and verify the season was locked
    const seasonsAccount = await rewardAuthorityProgram.account.seasons.fetch(seasonsAddress);
    const lockedSeason = seasonsAccount.seasons[0];

    expect(lockedSeason.coordinators.length).toBeGreaterThan(0);
    expect(lockedSeason.coordinators).toContainEqual(COORDINATOR_KEYPAIR.publicKey);

    log.info(
      "Season locked successfully with coordinators:",
      lockedSeason.coordinators.map((c) => c.toBase58())
    );
  }, 30000);

  it("should fail to lock season twice", async () => {
    const seasonIndex = new anchor.BN(0);

    await expect(async () => {
      await rewardAuthorityProgram.methods
        .lockSeason(seasonIndex)
        .rpc();
    }).rejects.toThrow("SeasonAlreadyLocked");
  }, 30000);

  it("should fail to lock season with invalid index", async () => {
    const invalidSeasonIndex = new anchor.BN(999);

    await expect(async () => {
      await rewardAuthorityProgram.methods
        .lockSeason(invalidSeasonIndex)
        .rpc();
    }).rejects.toThrow("InvalidSeasonIndex");
  }, 30000);

  it("should fail to lock season with wrong authority", async () => {
    const seasonIndex = new anchor.BN(1);

    await expect(async () => {
      await poolProgram.methods
        .lockSeason(seasonIndex)
        .rpc();
    }).rejects.toThrow("StakingAdminAuthorityRequired");
  }, 30000);

  it("should verify locked season has correct data", async () => {
    const seasonsAccount = await rewardAuthorityProgram.account.seasons.fetch(seasonsAddress);

    expect(seasonsAccount.seasons.length).toBeGreaterThanOrEqual(3);

    const lockedSeason = seasonsAccount.seasons[0];
    expect(lockedSeason.coordinators.length).toBeGreaterThan(0);
    expect(lockedSeason.startEpoch.toString()).toBe("100");
    expect(lockedSeason.endEpoch.toString()).toBe("200");
    expect(lockedSeason.epochEmission.toString()).toBe("1000000");

    const unlockedSeason = seasonsAccount.seasons[1];
    expect(unlockedSeason.coordinators).toEqual([]);

    log.info("Verified season data:", {
      totalSeasons: seasonsAccount.seasons.length,
      lockedSeasonCoordinators: lockedSeason.coordinators.length,
      unlockedSeasonCoordinators: unlockedSeason.coordinators.length,
    });
  }, 30000);
});
