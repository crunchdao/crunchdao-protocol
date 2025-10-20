import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import {
  log,
  waitForConfirmation,
  addCoordinatorToPoolData,
  getCoordinatorPoolConfig,
} from "@crunchdao/sdk";

import { CoordinatorPool, Staking, StakingIDL } from "@crunchdao/programs";

import { getSeasonsAddress, setupCoordinatorPoolProgram } from "./spec.utils";
import {
  REWARD_AUTHORITY_KEYPAIR,
  STAKING_ADMIN_KEYPAIR,
  COORDINATOR_KEYPAIR,
  COORDINATOR_2_KEYPAIR,
  initializeTestAccounts,
  createInitialSeason,
} from "./spec.accounts.initialize";

// Season instructions check pool_config.reward_program_authority (foundation_wallet)
// But addCoordinator checks staking_admin_authority (deploy-keypair)
// So we need both keypairs


describe("Seasons Management", () => {
  let poolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let rewardAuthorityProgram: Program<CoordinatorPool>; // For season operations
  let stakingAdminProgram: Program<CoordinatorPool>; // For add coordinator
  let seasonsAddress: PublicKey;
  
  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    stakingProgram = new Program<Staking>(StakingIDL, provider);
    poolProgram = await setupCoordinatorPoolProgram(COORDINATOR_KEYPAIR);
    rewardAuthorityProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);
    stakingAdminProgram = await setupCoordinatorPoolProgram(STAKING_ADMIN_KEYPAIR);
    seasonsAddress = getSeasonsAddress();

    // Initialize all test accounts with standard configuration
    await initializeTestAccounts({
      stakingProgram,
      poolProgram: rewardAuthorityProgram,
      provider,
      initializeStaking: true,
      initializePool: true,
      initializeSeasons: false, // Will be tested explicitly
    });
  }, 60000);

  it("should initialize the seasons account", async () => {
    // Check if seasons account already exists (may be initialized by other tests)
    const existingAccount = await rewardAuthorityProgram.account.seasons.fetchNullable(seasonsAddress);

    if (existingAccount) {
      log.info("Seasons account already initialized, skipping initialization");
      expect(existingAccount.bump).toBeGreaterThan(0);
      return;
    }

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
    // Get the current number of seasons
    const seasonsBefore = await rewardAuthorityProgram.account.seasons.fetch(seasonsAddress);
    const seasonCountBefore = seasonsBefore.seasons.length;

    // Pass specific epoch values for this test (100-200)
    const tx = await createInitialSeason(
      rewardAuthorityProgram,
      new anchor.BN(100),
      new anchor.BN(200)
    );

    log.info("Created season, tx:", tx);

    // Fetch and verify the seasons account
    const seasonsAccount = await rewardAuthorityProgram.account.seasons.fetch(seasonsAddress);
    expect(seasonsAccount.seasons.length).toBe(seasonCountBefore + 1);

    // Get the newly created season (last one in the array)
    const season = seasonsAccount.seasons[seasonsAccount.seasons.length - 1];
    expect(season.startEpoch.toString()).toBe("100");
    expect(season.endEpoch.toString()).toBe("200");
    expect(season.epochEmission.toString()).toBe("1000000");
    expect(season.coordinators).toEqual([]);

    log.info("Season created successfully:", season);
  }, 30000);

  it("should create multiple seasons", async () => {
    const seasonsBefore = await rewardAuthorityProgram.account.seasons.fetch(seasonsAddress);
    const seasonCountBefore = seasonsBefore.seasons.length;

    // Create season with epochs 200-300
    const tx2 = await rewardAuthorityProgram.methods
      .createSeason(new anchor.BN(200), new anchor.BN(300), new anchor.BN(2000000))
      .rpc();

    await waitForConfirmation(tx2, provider.connection);

    // Create season with epochs 300-400
    const tx3 = await rewardAuthorityProgram.methods
      .createSeason(new anchor.BN(300), new anchor.BN(400), new anchor.BN(3000000))
      .rpc();

    await waitForConfirmation(tx3, provider.connection);

    log.info("Created additional seasons, tx2:", tx2, "tx3:", tx3);

    // Fetch and verify the seasons account
    const seasonsAccount = await rewardAuthorityProgram.account.seasons.fetch(seasonsAddress);
    expect(seasonsAccount.seasons.length).toBe(seasonCountBefore + 2);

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

    // Check if season 0 is already locked
    const seasonsBeforeLock = await rewardAuthorityProgram.account.seasons.fetch(seasonsAddress);
    const season0 = seasonsBeforeLock.seasons[0];
    const alreadyLocked = season0.coordinators.length > 0;

    // Lock season 0 with the coordinators (if not already locked)
    const seasonIndex = new anchor.BN(0);
    let tx: string | undefined;

    if (!alreadyLocked) {
      tx = await rewardAuthorityProgram.methods
        .lockSeason(seasonIndex, [new anchor.BN(0), new anchor.BN(1)])
        .rpc();

      await waitForConfirmation(tx, provider.connection);

      log.info("Locked season with coordinators, tx:", tx);
    } else {
      log.info("Season 0 already locked, skipping lock operation");
    }

    // Fetch and verify the season was locked
    const seasonsAccount = await rewardAuthorityProgram.account.seasons.fetch(seasonsAddress);
    const lockedSeason = seasonsAccount.seasons[0];

    expect(lockedSeason.coordinators.length).toBeGreaterThan(0);

    // If we locked it ourselves, we should have 2 coordinators
    // If it was already locked by staking.spec.ts, it might have only 1
    if (!alreadyLocked) {
      expect(lockedSeason.coordinators.length).toBe(2);
      expect(lockedSeason.coordinators[1].toString()).toBe("1");
    }

    log.info(
      "Season locked successfully with coordinators:",
      lockedSeason.coordinators.map((c) => c.toString())
    );
  }, 30000);

  it("should fail to lock season twice", async () => {
    const seasonIndex = new anchor.BN(0);
    const coordinators = [new anchor.BN(0), new anchor.BN(1)];

    await expect(async () => {
      await rewardAuthorityProgram.methods
        .lockSeason(seasonIndex, coordinators)
        .rpc();
    }).rejects.toThrow("SeasonAlreadyLocked");
  }, 30000);

  it("should fail to lock season with invalid index", async () => {
    const invalidSeasonIndex = new anchor.BN(999);
    const coordinators = [new anchor.BN(0), new anchor.BN(1)];
    await expect(async () => {
      await rewardAuthorityProgram.methods
        .lockSeason(invalidSeasonIndex, coordinators)
        .rpc();
    }).rejects.toThrow("InvalidSeasonIndex");
  }, 30000);

  it("should fail to lock season with wrong authority", async () => {
    const seasonIndex = new anchor.BN(1);
    const coordinators = [new anchor.BN(0), new anchor.BN(1)];
    await expect(async () => {
      await poolProgram.methods
        .lockSeason(seasonIndex, coordinators)
        .rpc();
    }).rejects.toThrow("StakingAdminAuthorityRequired");
  }, 30000);

  it("should verify locked season has correct data", async () => {
    const seasonsAccount = await rewardAuthorityProgram.account.seasons.fetch(seasonsAddress);

    expect(seasonsAccount.seasons.length).toBeGreaterThan(0);

    // Find the season with epochs 100-200 that we created earlier
    const ourSeason = seasonsAccount.seasons.find(
      (s) => s.startEpoch.toString() === "100" && s.endEpoch.toString() === "200"
    );

    expect(ourSeason).toBeDefined();
    if (ourSeason) {
      expect(ourSeason.epochEmission.toString()).toBe("1000000");
      // Note: Season 0 might be locked by other tests, so we just verify the data exists
      log.info("Found season with epochs 100-200:", ourSeason);
    }

    // Verify season 0 is locked (either by this test or by staking.spec.ts)
    const season0 = seasonsAccount.seasons[0];
    expect(season0.coordinators.length).toBeGreaterThan(0);

    log.info("Verified season data:", {
      totalSeasons: seasonsAccount.seasons.length,
      season0Coordinators: season0.coordinators.length,
    });
  }, 30000);
});
