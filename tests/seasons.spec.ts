import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program, Wallet } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import {
  log,
  requestAirdrop,
  waitForConfirmation,
  getNetworkConstants,
  addCoordinatorToPoolData,
  getCoordinatorPoolConfig,
  SEASONS_SEED,
} from "@crunchdao/sdk";

import { CoordinatorPool, CoordinatorPoolIDL } from "@crunchdao/programs";
import { loadKeypair } from "@crunchdao/shared-cli";

import { setupCoordinatorPoolProgram } from "./spec.utils";

const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
const COORDINATOR_KEYPAIR = loadKeypair("./accounts/staking_coordinator.json");
const COORDINATOR_2_KEYPAIR = loadKeypair("./accounts/user.json");

const COORDINATOR_POOL_PROGRAM_ID = new PublicKey(CoordinatorPoolIDL.address);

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
  let provider: AnchorProvider;
  let authorityProgram: Program<CoordinatorPool>;
  let seasonsAddress: PublicKey;
  let poolConfigPDA: PublicKey;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    poolProgram = await setupCoordinatorPoolProgram(COORDINATOR_KEYPAIR);
    authorityProgram = await setupCoordinatorPoolProgram(AUTHORITY_KEYPAIR);
    seasonsAddress = getSeasonsAddress();
    poolConfigPDA = PublicKey.findProgramAddressSync(
      [Buffer.from("coordinator_pool_config")],
      COORDINATOR_POOL_PROGRAM_ID
    )[0];

    // Request airdrops for test accounts
    await requestAirdrop(provider.connection, AUTHORITY_KEYPAIR.publicKey, 1);
    await requestAirdrop(provider.connection, COORDINATOR_KEYPAIR.publicKey, 1);
    await requestAirdrop(provider.connection, COORDINATOR_2_KEYPAIR.publicKey, 1);
  });

  it("should initialize the seasons account", async () => {
    const tx = await authorityProgram.methods
      .initialiseSeasons()
      .rpc();

    await waitForConfirmation(tx, provider.connection);

    log.info("Initialized seasons account, tx:", tx);

    // Fetch and verify the seasons account
    const seasonsAccount = await authorityProgram.account.seasons.fetch(seasonsAddress);
    expect(seasonsAccount.seasons).toEqual([]);
    expect(seasonsAccount.bump).toBeGreaterThan(0);

    log.info("Seasons account initialized successfully:", seasonsAccount);
  }, 30000);

  it("should fail to initialize seasons account twice", async () => {
    const poolConfig = await getCoordinatorPoolConfig(authorityProgram);

    await expect(async () => {
      await authorityProgram.methods
        .initialiseSeasons()
        .accounts({
          signer: AUTHORITY_KEYPAIR.publicKey,
        })
        .rpc();
    }).rejects.toThrow();
  }, 30000);

  it("should fail to initialize seasons with wrong authority", async () => {
    const poolConfig = await getCoordinatorPoolConfig(authorityProgram);

    await expect(async () => {
      await poolProgram.methods
        .initialiseSeasons()
        .accounts({
          signer: COORDINATOR_KEYPAIR.publicKey,
        })
        .rpc();
    }).rejects.toThrow("StakingAdminAuthorityRequired");
  }, 30000);

  it("should create a new season", async () => {
    const poolConfig = await getCoordinatorPoolConfig(authorityProgram);

    const startEpoch = new anchor.BN(100);
    const endEpoch = new anchor.BN(200);
    const epochEmission = new anchor.BN(1000000);

    const tx = await authorityProgram.methods
      .createSeason(startEpoch, endEpoch, epochEmission)
      .rpc();

    await waitForConfirmation(tx, provider.connection);

    log.info("Created season, tx:", tx);

    // Fetch and verify the seasons account
    const seasonsAccount = await authorityProgram.account.seasons.fetch(seasonsAddress);
    expect(seasonsAccount.seasons.length).toBe(1);

    const season = seasonsAccount.seasons[0];
    expect(season.startEpoch.toString()).toBe(startEpoch.toString());
    expect(season.endEpoch.toString()).toBe(endEpoch.toString());
    expect(season.epochEmission.toString()).toBe(epochEmission.toString());
    expect(season.coordinators).toEqual([]);

    log.info("Season created successfully:", season);
  }, 30000);

  it("should create multiple seasons", async () => {
    const poolConfig = await getCoordinatorPoolConfig(authorityProgram);

    // Create season 2
    const tx2 = await authorityProgram.methods
      .createSeason(new anchor.BN(200), new anchor.BN(300), new anchor.BN(2000000))
      .rpc();

    await waitForConfirmation(tx2, provider.connection);

    // Create season 3
    const tx3 = await authorityProgram.methods
      .createSeason(new anchor.BN(300), new anchor.BN(400), new anchor.BN(3000000))
      .rpc();

    await waitForConfirmation(tx3, provider.connection);

    log.info("Created additional seasons, tx2:", tx2, "tx3:", tx3);

    // Fetch and verify the seasons account
    const seasonsAccount = await authorityProgram.account.seasons.fetch(seasonsAddress);
    expect(seasonsAccount.seasons.length).toBe(3);

    log.info("Total seasons:", seasonsAccount.seasons.length);
  }, 30000);

  it("should fail to create season with invalid epoch range", async () => {
    const poolConfig = await getCoordinatorPoolConfig(authorityProgram);

    const startEpoch = new anchor.BN(500);
    const endEpoch = new anchor.BN(400); // end < start

    await expect(async () => {
      await authorityProgram.methods
        .createSeason(startEpoch, endEpoch, new anchor.BN(1000000))
        .accounts({
          signer: AUTHORITY_KEYPAIR.publicKey,
            })
        .rpc();
    }).rejects.toThrow("InvalidEpochRange");
  }, 30000);

  it("should fail to create overlapping season", async () => {
    const poolConfig = await getCoordinatorPoolConfig(authorityProgram);

    // Try to create a season that overlaps with existing season (100-200)
    const startEpoch = new anchor.BN(150);
    const endEpoch = new anchor.BN(250);

    await expect(async () => {
      await authorityProgram.methods
        .createSeason(startEpoch, endEpoch, new anchor.BN(1000000))
        .accounts({
          signer: AUTHORITY_KEYPAIR.publicKey,
            })
        .rpc();
    }).rejects.toThrow("SeasonOverlap");
  }, 30000);

  it("should fail to create season with wrong authority", async () => {
    const poolConfig = await getCoordinatorPoolConfig(authorityProgram);

    await expect(async () => {
      await poolProgram.methods
        .createSeason(new anchor.BN(500), new anchor.BN(600), new anchor.BN(1000000))
        .accounts({
          signer: COORDINATOR_KEYPAIR.publicKey,
            })
        .rpc();
    }).rejects.toThrow("StakingAdminAuthorityRequired");
  }, 30000);

  it("should lock season with coordinators from the pool", async () => {
    const poolConfig = await getCoordinatorPoolConfig(authorityProgram);

    // First, add coordinators to the pool if not already added
    const coordinatorPoolData = await authorityProgram.account.coordinatorPoolData.fetch(
      poolConfig.coordinatorPoolData
    );

    // Add coordinators if they're not already in the pool
    const coordinatorExists = coordinatorPoolData.coordinators.some(
      (c) => c.toBase58() === COORDINATOR_KEYPAIR.publicKey.toBase58()
    );

    if (!coordinatorExists) {
      log.info("Adding coordinator to pool:", COORDINATOR_KEYPAIR.publicKey.toBase58());
      const addTx = await addCoordinatorToPoolData(
        authorityProgram,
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
        authorityProgram,
        COORDINATOR_2_KEYPAIR.publicKey
      );
      await waitForConfirmation(addTx2, provider.connection);
    }

    // Now lock season 0 with the coordinators
    const seasonIndex = new anchor.BN(0);

    const tx = await authorityProgram.methods
      .lockSeason(seasonIndex)
      .rpc();

    await waitForConfirmation(tx, provider.connection);

    log.info("Locked season with coordinators, tx:", tx);

    // Fetch and verify the season was locked
    const seasonsAccount = await authorityProgram.account.seasons.fetch(seasonsAddress);
    const lockedSeason = seasonsAccount.seasons[0];

    expect(lockedSeason.coordinators.length).toBeGreaterThan(0);
    expect(lockedSeason.coordinators).toContainEqual(COORDINATOR_KEYPAIR.publicKey);

    log.info(
      "Season locked successfully with coordinators:",
      lockedSeason.coordinators.map((c) => c.toBase58())
    );
  }, 30000);

  it("should fail to lock season twice", async () => {
    const poolConfig = await getCoordinatorPoolConfig(authorityProgram);

    const seasonIndex = new anchor.BN(0);

    await expect(async () => {
      await authorityProgram.methods
        .lockSeason(seasonIndex)
        .accounts({
          signer: AUTHORITY_KEYPAIR.publicKey,
              })
        .rpc();
    }).rejects.toThrow("SeasonAlreadyLocked");
  }, 30000);

  it("should fail to lock season with invalid index", async () => {
    const poolConfig = await getCoordinatorPoolConfig(authorityProgram);

    const invalidSeasonIndex = new anchor.BN(999);

    await expect(async () => {
      await authorityProgram.methods
        .lockSeason(invalidSeasonIndex)
        .accounts({
          signer: AUTHORITY_KEYPAIR.publicKey,
              })
        .rpc();
    }).rejects.toThrow("InvalidSeasonIndex");
  }, 30000);

  it("should fail to lock season with wrong authority", async () => {
    const poolConfig = await getCoordinatorPoolConfig(authorityProgram);

    const seasonIndex = new anchor.BN(1);

    await expect(async () => {
      await poolProgram.methods
        .lockSeason(seasonIndex)
        .accounts({
          signer: COORDINATOR_KEYPAIR.publicKey,
              })
        .rpc();
    }).rejects.toThrow("StakingAdminAuthorityRequired");
  }, 30000);

  it("should verify locked season has correct data", async () => {
    const seasonsAccount = await authorityProgram.account.seasons.fetch(seasonsAddress);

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
