import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program, BN } from "@coral-xyz/anchor";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  REWARD_AUTHORITY_KEYPAIR,
  AUTHORITY_KEYPAIR,
  initializeTestAccounts,
  preparePoolForCoordinator,
  mintCrnchTo,
  mintUSDCTo,
} from "./spec.accounts.initialize";
import { CoordinatorPool, Coordinator, Staking, StakingIDL } from "@crunchdao/programs";
import { setupCoordinatorPoolProgram, setupProgram } from "./spec.utils";
import {
  requestAirdrop,
  log,
  registerCoordinator,
  approveCoordinator,
  getCoordinatorAddress,
  getStakingConfig,
  CrunchAccountServiceWithContext,
  CrunchDirectExecutionWrapper,
  CrunchAccountService,
} from "@crunchdao/sdk";

describe("Checkpoint Emission with Address Index Mapping", () => {
  let stakingProgram: Program<Staking>;
  let poolProgram: Program<CoordinatorPool>;
  let coordinatorProgram: Program<Coordinator>;
  let authorityProgram: Program<Coordinator>;
  let provider: AnchorProvider;
  let crunchAccountService: CrunchAccountService;
  // Test wallets
  const cruncherWallets: Keypair[] = [];

  // Store mapped indices for validation
  const addressToIndexMap = new Map<string, number>();

  // Constants
  const NUM_CRUNCHERS = 5;
  const ADDRESS_INDEX_MAP_ITEM_SEED = "address_index_map_item";
  const COORDINATOR_POOL_CONFIG = "coordinator_pool_config_v3";

  let crunchAddress: PublicKey;
  let coordinatorPDA: PublicKey;
  let checkpointClaimRecordPDAs: PublicKey[] = []; // One per cruncher
  // Get address index map for validation
  let addressIndexMapPubkey: PublicKey;

  const COORDINATOR_KEYPAIR = Keypair.generate();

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

    log.info(`Created ${cruncherWallets.length} cruncher wallets`);
  }, 120000);

  it("setups the necessary accounts", async () => {
    await initializeTestAccounts({
      stakingProgram,
      poolProgram,
      provider,
      initializeStaking: true,
      initializePool: true,
      initializeSeasons: true,
    });

    const stakingConfig = await getStakingConfig(stakingProgram);
    await mintCrnchTo(provider.connection, COORDINATOR_KEYPAIR, stakingConfig, 1000);
    crunchAccountService = CrunchAccountServiceWithContext({
      program: coordinatorProgram,
    });
    const coordinatorConfig = await crunchAccountService.getCoordinatorConfig();
    await mintUSDCTo(provider.connection, COORDINATOR_KEYPAIR, coordinatorConfig, 1000);
  }, 120000);

  it("sets up a coordinator and crunch", async () => {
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
    const crunchService = CrunchDirectExecutionWrapper.createForKeypair(COORDINATOR_KEYPAIR);

    await crunchService.createCrunch({
      name: crunchName,
      payoutAmount: 1,
      maxModelsPerCruncher: 10,
    });

    crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    log.info(`✓ Crunch created: ${crunchAddress.toBase58()}`);

    // Deposit USDC into the crunch reward vault
    const depositAmount = 1;
    await crunchService.depositRewardUsdc(crunchName, depositAmount);
    log.info(`✓ Deposited ${depositAmount} USDC into reward vault`);

    // Start the crunch
    await crunchService.startCrunch(crunchName);
    log.info(`✓ Crunch started`);

    // Register all crunchers for the crunch
    // Derive CrunchRegistrationState PDA (shared across all crunchers)
    const [crunchRegistrationStatePDA] = PublicKey.findProgramAddressSync(
      [Buffer.from("crunch_registration_state_2"), crunchAddress.toBuffer()],
      coordinatorProgram.programId
    );

    for (let i = 0; i < NUM_CRUNCHERS; i++) {
      const cruncherWallet = cruncherWallets[i];
      const cruncherName = `test-cruncher-${i}`;

      // Derive cruncher PDA
      const [cruncherPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("cruncher"), cruncherWallet.publicKey.toBuffer()],
        coordinatorProgram.programId
      );

      // Derive CheckpointClaimRecord PDA for this cruncher
      const [checkpointClaimRecordPDA] = PublicKey.findProgramAddressSync(
        [
          Buffer.from("payout_checkpoint_claim_record"),
          crunchAddress.toBuffer(),
          cruncherPDA.toBuffer(),
        ],
        coordinatorProgram.programId
      );

      // Store the CheckpointClaimRecord PDA
      checkpointClaimRecordPDAs.push(checkpointClaimRecordPDA);

      // Airdrop SOL to cruncher wallet for registration
      await requestAirdrop(provider.connection, cruncherWallet.publicKey, 1);

      const hotkey = Keypair.generate().publicKey;
      // Register cruncher
      await coordinatorProgram.methods
        .registerCruncher(crunchName, cruncherName, hotkey)
        .accountsPartial({
          signer: cruncherWallet.publicKey,
          payer: cruncherWallet.publicKey,
          cruncher: cruncherPDA,
          payoutClaimRecord: checkpointClaimRecordPDA,
          crunchRegistrationState: crunchRegistrationStatePDA,
          crunch: crunchAddress,
        })
        .signers([cruncherWallet])
        .rpc();

      log.info(`✓ Cruncher ${i} registered: ${cruncherPDA.toBase58()}`);
      log.debug(`  CheckpointClaimRecord PDA: ${checkpointClaimRecordPDA.toBase58()}`);
    }

    log.info(`✓ All ${NUM_CRUNCHERS} crunchers registered`);

    // Verify the crunch was created correctly
    const crunchAccount = await crunchAccountService.getCrunch(crunchAddress);

    // The crunch stores the coordinator PDA, not the wallet pubkey
    coordinatorPDA = getCoordinatorAddress(COORDINATOR_KEYPAIR.publicKey);
    log.info(`Crunch coordinator: ${crunchAccount.coordinator.toBase58()}`);
    log.info(`Expected coordinator PDA: ${coordinatorPDA.toBase58()}`);
    expect(crunchAccount.coordinator.toBase58()).toBe(coordinatorPDA.toBase58());
  }, 180000);

  it("maps addresses to indices and creates emission checkpoint with index-based rewards", async () => {
    // Get pool config PDA
    const [poolConfigPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from(COORDINATOR_POOL_CONFIG)],
      poolProgram.programId
    );

    const poolConfig = await poolProgram.account.coordinatorPoolConfig.fetch(poolConfigPDA);
    addressIndexMapPubkey = poolConfig.addressIndexMap;

    log.info("Pool config PDA:", poolConfigPDA.toBase58());
    log.info("Address index map:", addressIndexMapPubkey.toBase58());

    // PHASE 1: Map all addresses to indices
    log.info("\n=== PHASE 1: Mapping Addresses to Indices ===");
    let expectedNextIndex = 0;

    // Map wallet addresses (not cruncher PDAs)
    for (let i = 0; i < cruncherWallets.length; i++) {
      const cruncherWallet = cruncherWallets[i];
      const walletAddress = cruncherWallet.publicKey; // Store wallet address

      const [addressIndexMapItemPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(ADDRESS_INDEX_MAP_ITEM_SEED), walletAddress.toBuffer()],
        poolProgram.programId
      );

      // Get the correct CheckpointClaimRecord PDA for this cruncher
      const checkpointClaimRecordPDA = checkpointClaimRecordPDAs[i];

      log.debug(`Mapping wallet ${i}: ${walletAddress.toBase58()} -> index ${expectedNextIndex}`);

      try {
        await poolProgram.methods
          .mapAddressToNextIndex(walletAddress) // Pass wallet address
          .accountsPartial({
            payer: COORDINATOR_KEYPAIR.publicKey,
            addressIndexMap: addressIndexMapPubkey,
            addressIndexMapItem: addressIndexMapItemPDA,
            crunch: crunchAddress,
            coordinator: coordinatorPDA,
            payoutClaimRecord: checkpointClaimRecordPDA,
          })
          .signers([COORDINATOR_KEYPAIR])
          .rpc();
      } catch (error) {
        log.error(`Error mapping address ${walletAddress.toBase58()}: ${error}`);
        throw error;
      }

      addressToIndexMap.set(walletAddress.toBase58(), expectedNextIndex);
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

    // Validate bidirectional mapping for all wallet addresses
    for (const [addressStr, expectedIndex] of addressToIndexMap.entries()) {
      const address = new PublicKey(addressStr);
      const storedIndex = addressIndexMapperAccount.index[expectedIndex];
      const storedAddress = addressIndexMapperAccount.address[expectedIndex];

      expect(storedIndex).toBe(expectedIndex);
      expect(storedAddress.toBase58()).toBe(address.toBase58());
      log.debug(
        `✓ Verified mapping: index ${expectedIndex} -> ${address.toBase58()} (wallet address)`
      );
    }

    // PHASE 3: Validate AddressIndexMapItem PDAs (sample 3 wallet addresses)
    log.info("\n=== PHASE 3: Validating AddressIndexMapItem PDAs ===");

    // Sample cruncher indices to validate
    const sampleIndices = [0, 2, 4];

    for (const i of sampleIndices) {
      const cruncherWallet = cruncherWallets[i];
      const walletAddress = cruncherWallet.publicKey;

      const [addressIndexMapItemPDA, bump] = PublicKey.findProgramAddressSync(
        [Buffer.from(ADDRESS_INDEX_MAP_ITEM_SEED), walletAddress.toBuffer()],
        poolProgram.programId
      );

      const mapItem = await poolProgram.account.addressIndexMapItem.fetch(addressIndexMapItemPDA);
      const expectedIndex = addressToIndexMap.get(walletAddress.toBase58())!;

      expect(mapItem.index).toBe(expectedIndex);
      expect(mapItem.address.toBase58()).toBe(walletAddress.toBase58());
      expect(mapItem.bump).toBe(bump);

      log.info(
        `✓ AddressIndexMapItem PDA verified: ${walletAddress.toBase58()} (wallet address) -> index ${
          mapItem.index
        }, bump ${mapItem.bump}`
      );
    }

    log.info("\n✅ All address-to-index mappings validated successfully!");
  }, 180000);

  it("creates emission checkpoint with indices and validates checkpoint data", async () => {
    // PHASE 5: Create Emission Checkpoint with Mapped Indices
    log.info("\n=== PHASE 5: Creating Emission Checkpoint with Indices ===");

    // Prepare index arrays and reward amounts based on our mapped wallet addresses
    // Note: Rewards are percentages of the epoch fund (scaled values), not absolute token amounts
    const cruncherIndices = cruncherWallets.map((w) => {
      // Look up wallet address in the map
      return addressToIndexMap.get(w.publicKey.toBase58())!;
    });
    const cruncherRewards = cruncherIndices.map(() => new BN(200_000_000)); // Percentage of epoch fund per cruncher

    const crunchers = cruncherWallets.map((w) => {
      // Look up wallet address in the map
      return {
        cruncherIndex: addressToIndexMap.get(w.publicKey.toBase58())!,
        rewardPct: new BN(200_000_000),
      };
    });
    log.debug("Cruncher indices:", cruncherIndices);

    // Get pool config to find emission checkpoints buffer
    const [poolConfigPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from(COORDINATOR_POOL_CONFIG)],
      poolProgram.programId
    );

    const poolConfig = await poolProgram.account.coordinatorPoolConfig.fetch(poolConfigPDA);
    const emissionCheckpointsBuffer = poolConfig.emissionCheckpointsBuffer;
    const coordinatorPoolData = poolConfig.coordinatorPoolData;

    log.info("Emission checkpoints buffer:", emissionCheckpointsBuffer.toBase58());
    log.info("Coordinator pool data:", coordinatorPoolData.toBase58());

    const toFrac64Percentage = (value: string) => {
      const numeric = parseFloat(value);
      if (isNaN(numeric) || numeric < 0 || numeric > 100) {
        throw new Error(`Invalid percentage "${value}". Provide a value between 0 and 100.`);
      }
      // Convert percentage to FRAC_64 format: percentage * 1_000_000_000 / 100
      return new BN(Math.round((numeric * 1_000_000_000) / 100));
    };

    await poolProgram.methods
      .setCrunchFundConfig(
        toFrac64Percentage("50"),
        toFrac64Percentage("30"),
        toFrac64Percentage("20")
      )
      .accountsPartial({
        coordinator: COORDINATOR_KEYPAIR.publicKey, // The signing wallet
        crunch: crunchAddress,
        poolData: coordinatorPoolData,
      })
      .signers([COORDINATOR_KEYPAIR])
      .rpc();

    // Call add_emission_checkpoint with CheckpointClaimRecord PDAs for validation
    await poolProgram.methods
      .addEmissionCheckpoint(
        crunchers,
        [
          {
            provider: PublicKey.unique(),
            rewardPct: new BN(1000_000_000),
          },
        ],
        [
          {
            provider: PublicKey.unique(),
            rewardPct: new BN(1000_000_000),
          },
        ]
      )
      .accountsPartial({
        coordinator: COORDINATOR_KEYPAIR.publicKey, // The signing wallet
        crunch: crunchAddress,
        poolConfig: poolConfigPDA,
        coordinatorPoolData: coordinatorPoolData,
        emissionCheckpointsBuffer: emissionCheckpointsBuffer,
        addressIndexMap: addressIndexMapPubkey,
      })
      .remainingAccounts([
        // Pass CheckpointClaimRecord PDAs for validation
        ...checkpointClaimRecordPDAs.map((pda) => ({
          pubkey: pda,
          isSigner: false,
          isWritable: false, // Read-only for validation
        })),
      ])
      .signers([COORDINATOR_KEYPAIR])
      .rpc();

    log.info("✓ Emission checkpoint created successfully with full validation");

    // PHASE 6: Validate Checkpoint Indices Match Mapped Addresses
    log.info("\n=== PHASE 6: Validating Checkpoint Indices ===");

    const emissionBuffer = await poolProgram.account.emissionCheckpointsBuffer.fetch(
      emissionCheckpointsBuffer
    );

    // Find the coordinator index in the pool
    const coordinatorPoolDataAccount = await poolProgram.account.coordinatorPoolData.fetch(
      poolConfig.coordinatorPoolData
    );

    let coordinatorIndex = -1;
    for (let i = 0; i < coordinatorPoolDataAccount.coordinators.length; i++) {
      if (
        coordinatorPoolDataAccount.coordinators[i].toBase58() ===
        COORDINATOR_KEYPAIR.publicKey.toBase58()
      ) {
        coordinatorIndex = i;
        break;
      }
    }

    expect(coordinatorIndex).toBeGreaterThanOrEqual(0);
    log.info(`Coordinator index in pool: ${coordinatorIndex}`);

    // Get the checkpoint count and calculate ring buffer index
    const checkpointCount = emissionBuffer.checkpointEvents.checkpointCounts[coordinatorIndex];
    const ringIndex = Number((Number(checkpointCount) - 1) % 24); // MAX_CHECKPOINTS_PER_COORDINATOR = 24

    log.info(`Checkpoint count: ${checkpointCount}, ring index: ${ringIndex}`);

    // Get the checkpoint
    const checkpoint = emissionBuffer.checkpointEvents.checkpoints[coordinatorIndex][ringIndex];

    log.info(`Checkpoint crunch: ${checkpoint.crunch.toBase58()}`);
    expect(checkpoint.crunch.toBase58()).toBe(crunchAddress.toBase58());

    // Validate cruncher indices
    log.info("\nValidating cruncher indices:");
    // Cross-reference back to address via AddressIndexMapper
    let addressIndexMap = await poolProgram.account.addressIndexMapper.fetch(
      poolConfig.addressIndexMap
    );
    log.info(`Fetched AddressIndexMapper: ${poolConfig.addressIndexMap.toBase58()}`);
    for (let i = 0; i < cruncherIndices.length; i++) {
      const expectedIndex = cruncherIndices[i];
      const storedIndex = checkpoint.crunchers[i].cruncherIndex;
      const storedReward = checkpoint.crunchers[i].rewardPct;

      expect(storedIndex).toBe(expectedIndex);
      expect(Number(storedReward)).toBe(cruncherRewards[i].toNumber());

      const mappedWalletAddress = addressIndexMap.address[expectedIndex];

      // Verify it matches the expected wallet address
      expect(mappedWalletAddress.toBase58()).toBe(cruncherWallets[i].publicKey.toBase58());

      log.info(
        `✓ Cruncher ${i}: index ${storedIndex}, reward ${storedReward}, wallet address ${mappedWalletAddress.toBase58()}`
      );
    }

    log.info("\n✅ All emission checkpoint indices validated successfully!");
    log.info("✅ End-to-end address-to-index mapping test PASSED!");
  }, 240000);
});
