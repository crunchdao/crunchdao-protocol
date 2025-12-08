import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program, BN } from "@coral-xyz/anchor";
import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import {
  REWARD_AUTHORITY_KEYPAIR,
  COORDINATOR_KEYPAIR,
  AUTHORITY_KEYPAIR,
  initializeTestAccounts,
  preparePoolForCoordinator,
} from "./spec.accounts.initialize";
import { CoordinatorPool, Coordinator, Staking, StakingIDL } from "@crunchdao/programs";
import { setupCoordinatorPoolProgram, setupProgram } from "./spec.utils";
import {
  requestAirdrop,
  log,
  setLevel,
  CrunchServiceWithContext,
  registerCoordinator,
  approveCoordinator,
  getCoordinatorAddress,
} from "@crunchdao/sdk";

setLevel("warn");

describe("Checkpoint Emission with Address Index Mapping", () => {
  let stakingProgram: Program<Staking>;
  let poolProgram: Program<CoordinatorPool>;
  let coordinatorProgram: Program<Coordinator>;
  let authorityProgram: Program<Coordinator>;
  let provider: AnchorProvider;

  // Test wallets
  const cruncherWallets: Keypair[] = [];
  const dataProviderWallets: Keypair[] = [];
  const computeProviderWallets: Keypair[] = [];

  // Store mapped indices for validation
  const addressToIndexMap = new Map<string, number>();

  // Constants
  const NUM_CRUNCHERS = 5;
  const NUM_DATA_PROVIDERS = 3;
  const NUM_COMPUTE_PROVIDERS = 2;
  const ADDRESS_INDEX_MAP_ITEM_SEED = "address_index_map_item";
  const COORDINATOR_POOL_CONFIG = "coordinator_pool_config_v3";

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    stakingProgram = new Program<Staking>(StakingIDL, provider);
    poolProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);
    coordinatorProgram = await setupProgram(COORDINATOR_KEYPAIR);
    authorityProgram = await setupProgram(AUTHORITY_KEYPAIR);

    await requestAirdrop(provider.connection, REWARD_AUTHORITY_KEYPAIR.publicKey, 19);
    await requestAirdrop(provider.connection, COORDINATOR_KEYPAIR.publicKey, 19);
    await requestAirdrop(provider.connection, AUTHORITY_KEYPAIR.publicKey, 19);

    // Create test wallets
    for (let i = 0; i < NUM_CRUNCHERS; i++) {
      cruncherWallets.push(Keypair.generate());
    }
    for (let i = 0; i < NUM_DATA_PROVIDERS; i++) {
      dataProviderWallets.push(Keypair.generate());
    }
    for (let i = 0; i < NUM_COMPUTE_PROVIDERS; i++) {
      computeProviderWallets.push(Keypair.generate());
    }

    log.info(`Created ${cruncherWallets.length} cruncher wallets`);
    log.info(`Created ${dataProviderWallets.length} data provider wallets`);
    log.info(`Created ${computeProviderWallets.length} compute provider wallets`);
  }, 120000);

  it("creates a staking config", async () => {
    await initializeTestAccounts({
      stakingProgram,
      poolProgram,
      provider,
      initializeStaking: true,
      initializePool: true,
      initializeSeasons: true,
    });
  }, 120000);

  it("maps addresses to indices and creates emission checkpoint with index-based rewards", async () => {
    // Get pool config PDA
    const [poolConfigPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from(COORDINATOR_POOL_CONFIG)],
      poolProgram.programId
    );

    const poolConfig = await poolProgram.account.coordinatorPoolConfig.fetch(poolConfigPDA);
    const addressIndexMapPubkey = poolConfig.addressIndexMap;

    log.info("Pool config PDA:", poolConfigPDA.toBase58());
    log.info("Address index map:", addressIndexMapPubkey.toBase58());

    // PHASE 1: Map all addresses to indices
    log.info("\n=== PHASE 1: Mapping Addresses to Indices ===");
    let expectedNextIndex = 0;

    // Map cruncher addresses
    for (let i = 0; i < cruncherWallets.length; i++) {
      const address = cruncherWallets[i].publicKey;
      const [addressIndexMapItemPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(ADDRESS_INDEX_MAP_ITEM_SEED), address.toBuffer()],
        poolProgram.programId
      );

      log.debug(`Mapping cruncher ${i}: ${address.toBase58()} -> index ${expectedNextIndex}`);

      await poolProgram.methods
        .mapAddressToNextIndex(address)
        .accountsPartial({
          signer: REWARD_AUTHORITY_KEYPAIR.publicKey,
          addressIndexMap: addressIndexMapPubkey,
          addressIndexMapItem: addressIndexMapItemPDA,
        })
        .signers([REWARD_AUTHORITY_KEYPAIR])
        .rpc();

      addressToIndexMap.set(address.toBase58(), expectedNextIndex);
      expectedNextIndex++;
    }

    // Map data provider addresses
    for (let i = 0; i < dataProviderWallets.length; i++) {
      const address = dataProviderWallets[i].publicKey;
      const [addressIndexMapItemPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(ADDRESS_INDEX_MAP_ITEM_SEED), address.toBuffer()],
        poolProgram.programId
      );

      log.debug(`Mapping data provider ${i}: ${address.toBase58()} -> index ${expectedNextIndex}`);

      await poolProgram.methods
        .mapAddressToNextIndex(address)
        .accountsPartial({
          signer: REWARD_AUTHORITY_KEYPAIR.publicKey,
          addressIndexMap: addressIndexMapPubkey,
          addressIndexMapItem: addressIndexMapItemPDA,
        })
        .signers([REWARD_AUTHORITY_KEYPAIR])
        .rpc();

      addressToIndexMap.set(address.toBase58(), expectedNextIndex);
      expectedNextIndex++;
    }

    // Map compute provider addresses
    for (let i = 0; i < computeProviderWallets.length; i++) {
      const address = computeProviderWallets[i].publicKey;
      const [addressIndexMapItemPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(ADDRESS_INDEX_MAP_ITEM_SEED), address.toBuffer()],
        poolProgram.programId
      );

      log.debug(
        `Mapping compute provider ${i}: ${address.toBase58()} -> index ${expectedNextIndex}`
      );

      await poolProgram.methods
        .mapAddressToNextIndex(address)
        .accountsPartial({
          signer: REWARD_AUTHORITY_KEYPAIR.publicKey,
          addressIndexMap: addressIndexMapPubkey,
          addressIndexMapItem: addressIndexMapItemPDA,
        })
        .signers([REWARD_AUTHORITY_KEYPAIR])
        .rpc();

      addressToIndexMap.set(address.toBase58(), expectedNextIndex);
      expectedNextIndex++;
    }

    log.info(`Total addresses mapped: ${addressToIndexMap.size}`);

    // PHASE 2: Validate AddressIndexMapper account
    log.info("\n=== PHASE 2: Validating AddressIndexMapper Account ===");

    const addressIndexMapperAccount = await poolProgram.account.addressIndexMapper.fetch(
      addressIndexMapPubkey
    );

    log.info(`AddressIndexMapper.next_index: ${addressIndexMapperAccount.nextIndex}`);
    expect(addressIndexMapperAccount.nextIndex).toBe(expectedNextIndex);

    // Validate bidirectional mapping for all addresses
    for (const [addressStr, expectedIndex] of addressToIndexMap.entries()) {
      const address = new PublicKey(addressStr);
      const storedIndex = addressIndexMapperAccount.index[expectedIndex];
      const storedAddress = addressIndexMapperAccount.address[expectedIndex];

      expect(storedIndex).toBe(expectedIndex);
      expect(storedAddress.toBase58()).toBe(address.toBase58());
      log.debug(`✓ Verified mapping: index ${expectedIndex} -> ${address.toBase58()}`);
    }

    // PHASE 3: Validate AddressIndexMapItem PDAs (sample 4 addresses)
    log.info("\n=== PHASE 3: Validating AddressIndexMapItem PDAs ===");

    const sampleAddresses = [
      cruncherWallets[0].publicKey,
      cruncherWallets[2].publicKey,
      dataProviderWallets[0].publicKey,
      computeProviderWallets[0].publicKey,
    ];

    for (const address of sampleAddresses) {
      const [addressIndexMapItemPDA, bump] = PublicKey.findProgramAddressSync(
        [Buffer.from(ADDRESS_INDEX_MAP_ITEM_SEED), address.toBuffer()],
        poolProgram.programId
      );

      const mapItem = await poolProgram.account.addressIndexMapItem.fetch(addressIndexMapItemPDA);
      const expectedIndex = addressToIndexMap.get(address.toBase58())!;

      expect(mapItem.index).toBe(expectedIndex);
      expect(mapItem.address.toBase58()).toBe(address.toBase58());
      expect(mapItem.bump).toBe(bump);

      log.info(
        `✓ AddressIndexMapItem PDA verified: ${address.toBase58()} -> index ${
          mapItem.index
        }, bump ${mapItem.bump}`
      );
    }

    log.info("\n✅ All address-to-index mappings validated successfully!");
  }, 180000);

  it("creates emission checkpoint with indices and validates checkpoint data", async () => {
    log.info("\n=== PHASE 4: Setting Up Coordinator and Crunch ===");

    // Register the coordinator in the coordinator program
    const registerTx = await registerCoordinator(coordinatorProgram, "test-emission-coordinator");
    log.info(`✓ Coordinator registered: ${registerTx}`);

    // Approve the coordinator (admin action)
    const approveTx = await approveCoordinator(authorityProgram, COORDINATOR_KEYPAIR.publicKey);
    log.info(`✓ Coordinator approved: ${approveTx}`);

    // Prepare the coordinator for the pool (adds coordinator to pool and self-stakes)
    await preparePoolForCoordinator(COORDINATOR_KEYPAIR);
    log.info(`✓ Coordinator prepared: ${COORDINATOR_KEYPAIR.publicKey.toBase58()}`);

    // Create a crunch for testing
    const crunchName = "test-emission-crunch";
    const crunchService = CrunchServiceWithContext({
      program: coordinatorProgram,
    });

    const createCrunchInstruction = await crunchService.createCrunchInstruction(
      {
        name: crunchName,
        payoutAmount: 1000000,
        maxModelsPerCruncher: 10,
      },
      COORDINATOR_KEYPAIR.publicKey
    );

    const createCrunchTx = new Transaction().add(createCrunchInstruction);
    await coordinatorProgram.provider.sendAndConfirm(createCrunchTx, [COORDINATOR_KEYPAIR]);

    const crunchAccountService = crunchService.getAccountService();
    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    log.info(`✓ Crunch created: ${crunchAddress.toBase58()}`);

    // Verify the crunch was created correctly
    const crunchAccount = await crunchAccountService.getCrunch(crunchAddress);

    // The crunch stores the coordinator PDA, not the wallet pubkey
    const coordinatorPDA = getCoordinatorAddress(COORDINATOR_KEYPAIR.publicKey);
    log.info(`Crunch coordinator: ${crunchAccount.coordinator.toBase58()}`);
    log.info(`Expected coordinator PDA: ${coordinatorPDA.toBase58()}`);
    expect(crunchAccount.coordinator.toBase58()).toBe(coordinatorPDA.toBase58());

    // PHASE 5: Create Emission Checkpoint with Mapped Indices
    log.info("\n=== PHASE 5: Creating Emission Checkpoint with Indices ===");

    // Prepare index arrays and reward amounts based on our mapped addresses
    const cruncherIndices = cruncherWallets.map(
      (w) => addressToIndexMap.get(w.publicKey.toBase58())!
    );
    const cruncherRewards = cruncherIndices.map(() => new BN(100000)); // 100k reward each

    const dataProviderIndices = dataProviderWallets.map(
      (w) => addressToIndexMap.get(w.publicKey.toBase58())!
    );
    const dataProviderRewards = dataProviderIndices.map(() => new BN(50000)); // 50k reward each

    const computeProviderIndices = computeProviderWallets.map(
      (w) => addressToIndexMap.get(w.publicKey.toBase58())!
    );
    const computeProviderRewards = computeProviderIndices.map(() => new BN(75000)); // 75k reward each

    log.debug("Cruncher indices:", cruncherIndices);
    log.debug("Data provider indices:", dataProviderIndices);
    log.debug("Compute provider indices:", computeProviderIndices);

    // Get pool config to find emission checkpoints buffer
    const [poolConfigPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from(COORDINATOR_POOL_CONFIG)],
      poolProgram.programId
    );

    const poolConfig = await poolProgram.account.coordinatorPoolConfig.fetch(poolConfigPDA);
    const emissionCheckpointsBuffer = poolConfig.emissionCheckpointsBuffer;

    log.info("Emission checkpoints buffer:", emissionCheckpointsBuffer.toBase58());

    // Call add_emission_checkpoint
    await poolProgram.methods
      .addEmissionCheckpoint(
        cruncherIndices,
        cruncherRewards,
        computeProviderIndices,
        computeProviderRewards,
        dataProviderIndices,
        dataProviderRewards
      )
      .accountsPartial({
        coordinator: COORDINATOR_KEYPAIR.publicKey, // The signing wallet
        crunch: crunchAddress,
        emissionCheckpointsBuffer: emissionCheckpointsBuffer,
      })
      .signers([COORDINATOR_KEYPAIR])
      .rpc();

    log.info("✓ Emission checkpoint created successfully");

    // PHASE 6: Validate Checkpoint Indices Match Mapped Addresses
    log.info("\n=== PHASE 6: Validating Checkpoint Indices ===");

    const emissionBuffer = await poolProgram.account.emissionCheckpointsBuffer.fetch(
      emissionCheckpointsBuffer
    );

    // Find the coordinator index in the pool
    const coordinatorPoolData = await poolProgram.account.coordinatorPoolData.fetch(
      poolConfig.coordinatorPoolData
    );

    let coordinatorIndex = -1;
    for (let i = 0; i < coordinatorPoolData.coordinators.length; i++) {
      if (
        coordinatorPoolData.coordinators[i].toBase58() === COORDINATOR_KEYPAIR.publicKey.toBase58()
      ) {
        coordinatorIndex = i;
        break;
      }
    }

    expect(coordinatorIndex).toBeGreaterThanOrEqual(0);
    log.info(`Coordinator index in pool: ${coordinatorIndex}`);

    // Get the checkpoint count and calculate ring buffer index
    const checkpointCount = emissionBuffer.checkpointEvents.checkpointCounts[coordinatorIndex];
    const ringIndex = Number((Number(checkpointCount) - 1) % 12); // MAX_CHECKPOINTS_PER_COORDINATOR = 12

    log.info(`Checkpoint count: ${checkpointCount}, ring index: ${ringIndex}`);

    // Get the checkpoint
    const checkpoint = emissionBuffer.checkpointEvents.checkpoints[coordinatorIndex][ringIndex];

    log.info(`Checkpoint crunch: ${checkpoint.crunch.toBase58()}`);
    expect(checkpoint.crunch.toBase58()).toBe(crunchAddress.toBase58());

    // Validate cruncher indices
    log.info("\nValidating cruncher indices:");
    for (let i = 0; i < cruncherIndices.length; i++) {
      const expectedIndex = cruncherIndices[i];
      const storedIndex = checkpoint.crunchers[i].cruncherIndex;
      const storedReward = checkpoint.crunchers[i].reward;

      expect(storedIndex).toBe(expectedIndex);
      expect(Number(storedReward)).toBe(cruncherRewards[i].toNumber());

      // Cross-reference back to address via AddressIndexMapper
      const addressIndexMapPubkey = poolConfig.addressIndexMap;
      const addressIndexMap = await poolProgram.account.addressIndexMapper.fetch(
        addressIndexMapPubkey
      );
      const mappedAddress = addressIndexMap.address[expectedIndex];

      expect(mappedAddress.toBase58()).toBe(cruncherWallets[i].publicKey.toBase58());

      log.info(
        `✓ Cruncher ${i}: index ${storedIndex}, reward ${storedReward}, address ${mappedAddress.toBase58()}`
      );
    }

    // Validate data provider indices
    log.info("\nValidating data provider indices:");
    for (let i = 0; i < dataProviderIndices.length; i++) {
      const expectedIndex = dataProviderIndices[i];
      const storedIndex = checkpoint.dataProviders[i].dataProvider;
      const storedReward = checkpoint.dataProviders[i].reward;

      expect(storedIndex).toBe(expectedIndex);
      expect(Number(storedReward)).toBe(dataProviderRewards[i].toNumber());

      // Cross-reference back to address
      const addressIndexMapPubkey = poolConfig.addressIndexMap;
      const addressIndexMap = await poolProgram.account.addressIndexMapper.fetch(
        addressIndexMapPubkey
      );
      const mappedAddress = addressIndexMap.address[expectedIndex];

      expect(mappedAddress.toBase58()).toBe(dataProviderWallets[i].publicKey.toBase58());

      log.info(
        `✓ Data provider ${i}: index ${storedIndex}, reward ${storedReward}, address ${mappedAddress.toBase58()}`
      );
    }

    // Validate compute provider indices
    log.info("\nValidating compute provider indices:");
    for (let i = 0; i < computeProviderIndices.length; i++) {
      const expectedIndex = computeProviderIndices[i];
      const storedIndex = checkpoint.computeProviders[i].computeProvider;
      const storedReward = checkpoint.computeProviders[i].reward;

      expect(storedIndex).toBe(expectedIndex);
      expect(Number(storedReward)).toBe(computeProviderRewards[i].toNumber());

      // Cross-reference back to address
      const addressIndexMapPubkey = poolConfig.addressIndexMap;
      const addressIndexMap = await poolProgram.account.addressIndexMapper.fetch(
        addressIndexMapPubkey
      );
      const mappedAddress = addressIndexMap.address[expectedIndex];

      expect(mappedAddress.toBase58()).toBe(computeProviderWallets[i].publicKey.toBase58());

      log.info(
        `✓ Compute provider ${i}: index ${storedIndex}, reward ${storedReward}, address ${mappedAddress.toBase58()}`
      );
    }

    log.info("\n✅ All emission checkpoint indices validated successfully!");
    log.info("✅ End-to-end address-to-index mapping test PASSED!");
  }, 240000);
});
