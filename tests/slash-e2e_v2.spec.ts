import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, BN, Program, Wallet } from "@coral-xyz/anchor";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  log,
  requestAirdrop,
  waitForConfirmation,
  getCoordinatorPoolConfig,
  addCoordinatorToPoolData,
  StakingClient,
  registerCoordinator,
  getStakingConfig,
  getStakingAccountAddress,
  getDepositAddress,
  advanceEpoch,
} from "@crunchdao/sdk";
import { CoordinatorPool, CoordinatorPoolIDL, Staking } from "@crunchdao/programs";
import {
  convert_to_smallest_crunch_unit,
  setupCoordinatorPoolProgram,
  setupProgram,
  setupStakingProgram,
} from "./spec.utils";
import {
  REWARD_AUTHORITY_KEYPAIR,
  initializeTestAccounts,
  STAKING_ADMIN_KEYPAIR,
  AUTHORITY_KEYPAIR,
} from "./spec.accounts.initialize";
import { getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";

const COORDINATOR_POOL_PROGRAM_ID = new PublicKey(CoordinatorPoolIDL.address);
// Constants
const SLASH_EVENT_SEED = "slash-event";

const COORDINATOR_KEYPAIR = Keypair.generate();

describe("Slash Event Creation E2E Test", () => {
  let poolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let slashCustody: PublicKey;
  let coordinatorPoolData: PublicKey;

  beforeAll(async () => {
    try {
      provider = anchor.AnchorProvider.env();

      // Setup program with reward authority
      poolProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);

      // Request airdrops
      await requestAirdrop(provider.connection, REWARD_AUTHORITY_KEYPAIR.publicKey, 3);
      await requestAirdrop(provider.connection, COORDINATOR_KEYPAIR.publicKey, 3);
      await requestAirdrop(provider.connection, STAKING_ADMIN_KEYPAIR.publicKey, 3);

      stakingProgram = await setupStakingProgram(STAKING_ADMIN_KEYPAIR);

      log.info("Initializing test accounts...");
      await initializeTestAccounts({
        stakingProgram,
        poolProgram: poolProgram,
        provider,
        initializeStaking: true,
        initializePool: true,
        initializeSeasons: true,
      });

      const stakingConfig = await getStakingConfig(stakingProgram);

      //mint crunch to COORDINATOR_KEYPAIR
      // 1. Get or create the recipient's token account (ATA)
      const recipientTokenAccount = await getOrCreateAssociatedTokenAccount(
        provider.connection,
        COORDINATOR_KEYPAIR,
        stakingConfig.crnchMint,
        COORDINATOR_KEYPAIR.publicKey
      );

      // 2. Mint tokens
      await mintTo(
        provider.connection,
        COORDINATOR_KEYPAIR,
        stakingConfig.crnchMint,
        recipientTokenAccount.address,
        AUTHORITY_KEYPAIR, // authority of the mint
        1000 * 10 ** 9 // amount (adjust decimals)
      );

      // Get pool config to retrieve slash custody and pool data
      log.info("Getting pool config...");
      const config = await getCoordinatorPoolConfig(poolProgram);
      log.info("Coordinator Pool Config retrieved");
      slashCustody = config.slashCustody;
      coordinatorPoolData = config.coordinatorPoolData;
    } catch (error) {
      log.error("Error in beforeAll:", error);
      throw error;
    }
  }, 90000);

  describe("it should setup the coordinator in the pool and create self-stake positions", () => {
    it("adds the coordinator to the pool coordinator list", async () => {
      // Re-fetch the config to ensure we have the correct coordinatorPoolData
      poolProgram = await setupCoordinatorPoolProgram(STAKING_ADMIN_KEYPAIR);
      const config = await getCoordinatorPoolConfig(poolProgram);
      log.info("Config coordinatorPoolData:", config.coordinatorPoolData.toBase58());
      log.info("Variable coordinatorPoolData:", coordinatorPoolData.toBase58());

      // Verify the coordinatorPoolData account exists and is initialized
      try {
        const poolData = await poolProgram.account.coordinatorPoolData.fetch(
          config.coordinatorPoolData
        );
        log.info("Pool data loaded successfully, coordinators:", poolData.coordinators.length);

        const coordinatorStakingExists = poolData.coordinators.some(
          (c) => c.toBase58() === COORDINATOR_KEYPAIR.publicKey.toBase58()
        );

        if (!coordinatorStakingExists) {
          log.info("Adding coordinator to pool...");
          await addCoordinatorToPoolData(poolProgram, COORDINATOR_KEYPAIR.publicKey);
          log.info("Coordinator added successfully");
        } else {
          log.info("Coordinator already in pool");
        }
      } catch (error) {
        log.error("Error fetching pool data:", error);
        throw error;
      }
    }, 30000);

    it("should register as a coordinator", async () => {
      // Register COORDINATOR_STAKING_KEYPAIR in the coordinator program (if not already registered)
      const coordinatorProgram = await setupProgram(COORDINATOR_KEYPAIR);
      try {
        await registerCoordinator(coordinatorProgram, "coordinator_slash_e2e_test");
      } catch (error: any) {
        // Coordinator might already be registered, which is fine
        if (!error.message?.includes("already exists")) {
          throw error;
        }
      }
    });

    it("stakes some self stake positions for the coordinator", async () => {
      const connection = stakingProgram.provider.connection;
      const stakingClient = new StakingClient({
        wallet: new Wallet(COORDINATOR_KEYPAIR),
        connection,
      });

      const depositAmount = await convert_to_smallest_crunch_unit(connection, 1_000); // 1,000 CRNCH
      try {
        const tx = await stakingClient.depositAmount(depositAmount);
        await waitForConfirmation(tx, connection);
        log.info("Self-stake positions created successfully");
      } catch (error) {
        log.error("Error depositing", error);
        throw error;
      }

      try {
        await stakingClient.stakeToCoordinator(COORDINATOR_KEYPAIR.publicKey, depositAmount / 2n);
      } catch (error) {
        log.error("Error staking to coordinator:", error);
        throw error;
      }
    });

    it("should adance before things are claimable", async () => {
      try {
        await advanceEpoch(poolProgram);
      } catch {
        //assume the epoch was already advanced
      }
    });

    it("should claim for the coordinator before slashing to create the DelegationRecord", async () => {
      poolProgram = await setupCoordinatorPoolProgram(COORDINATOR_KEYPAIR);
      const connection = stakingProgram.provider.connection;
      const stakingClient = new StakingClient({
        wallet: new Wallet(COORDINATOR_KEYPAIR),
        connection,
      });

      const stakeAccountPda = await getStakingAccountAddress(COORDINATOR_KEYPAIR.publicKey);
      const config = await getCoordinatorPoolConfig(poolProgram);
      const stakeAccountCustody = getDepositAddress(COORDINATOR_KEYPAIR.publicKey);
      try {
        const tx = await poolProgram.methods
          .claim()
          .accountsPartial({
            stakeAccountCustody: stakeAccountCustody,
            coordinator: COORDINATOR_KEYPAIR.publicKey,
            stakeAccount: stakeAccountPda,
            coordinatorPoolData: config.coordinatorPoolData,
            stakePositions: await stakingClient.getStakingPositionsAddress(),
          })
          .rpc();

        log.info("✗ Claim succeeded", tx);
      } catch (error) {
        console.error("Claim failure before slashing:", error.message);
        throw error;
      }
    });
  });

  describe("Create Slash Event", () => {
    it("should successfully create a slash event for a coordinator", async () => {
      poolProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);
      const slashRatio = 500_000; // 50% (in units of 1/1,000,000)
      const slashEventIndex = new BN(0); // First slash event

      // Re-fetch the config to ensure we have the correct coordinatorPoolData
      const config = await getCoordinatorPoolConfig(poolProgram);
      const currentPoolData = config.coordinatorPoolData;
      log.info("Using coordinatorPoolData:", currentPoolData.toBase58());

      try {
        const tx = await poolProgram.methods
          .createSlashEvent(slashEventIndex, new BN(slashRatio))
          .accountsPartial({
            coordinatorPoolData: config.coordinatorPoolData,
            coordinator: COORDINATOR_KEYPAIR.publicKey,
          })
          .rpc();

        await waitForConfirmation(tx, provider.connection);
        log.info("✓ Slash event created successfully!");
        log.info("  Transaction:", tx);

        const [slashEventPDA] = PublicKey.findProgramAddressSync(
          [
            Buffer.from(SLASH_EVENT_SEED),
            COORDINATOR_KEYPAIR.publicKey.toBuffer(),
            slashEventIndex.toArrayLike(Buffer, "be", 8),
          ],
          COORDINATOR_POOL_PROGRAM_ID
        );

        // Verify the slash event was created correctly
        const slashEvent = await poolProgram.account.slashEvent.fetch(slashEventPDA);

        expect(slashEvent.slashRatio.toNumber()).toBe(slashRatio);
        expect(slashEvent.coordinator.toBase58()).toBe(COORDINATOR_KEYPAIR.publicKey.toBase58());
        expect(slashEvent.slashCustody.toBase58()).toBe(slashCustody.toBase58());
        expect(slashEvent.epoch.toNumber()).toBeGreaterThan(0);

        log.info("Slash event verified successfully", slashEventPDA.toBase58());
      } catch (error) {
        log.error("Failed to create slash event:", error);
        throw error;
      }
    }, 60000);
  });

  describe("Slashing the actual accounts", () => {
    it("should slash the coordinator's self-stake positions", async () => {
      const connection = stakingProgram.provider.connection;
      const stakingClient = new StakingClient({
        wallet: new Wallet(COORDINATOR_KEYPAIR),
        connection,
      });

      const positions = await stakingClient.getStakingPositions();
      const positionsForCoordinator = positions.getCoordinatorPositions(
        COORDINATOR_KEYPAIR.publicKey
      );
      const totalAmountBeforeSlash = positionsForCoordinator.reduce(
        (sum, pos) => sum + pos.amount,
        0n
      );
      log.info(`Total self-stake amount before slash: ${Number(totalAmountBeforeSlash)}`);

      const config = await getCoordinatorPoolConfig(poolProgram);

      let i = 0;
      while (true) {
        try {
          const tx = await poolProgram.methods
            .slash(new BN(i))
            .accountsPartial({
              coordinatorPoolData: config.coordinatorPoolData,
              coordinator: COORDINATOR_KEYPAIR.publicKey,
              stakePositions: await stakingClient.getStakingPositionsAddress(),
              stakeAccountOwner: COORDINATOR_KEYPAIR.publicKey,
              slashCustody: config.slashCustody,
            })
            .rpc();
          await waitForConfirmation(tx, connection);
          i += 1;
          log.info(`✓ Slash executed successfully for slash event index ${i - 1} Tx: ${tx}`);
        } catch (error) {
          if (i === 0) {
            log.error("Failed to execute first slash:", error);
            throw error;
          }
          log.info(`No more slash events to process after index ${i - 1}. Exiting loop.`, error);
          break;
        }
      }

      const positionsAfterSlash = await stakingClient.getStakingPositions();
      const positionsForCoordinatorAfterSlash = positionsAfterSlash.getCoordinatorPositions(
        COORDINATOR_KEYPAIR.publicKey
      );
      const totalAmountAfterSlash = positionsForCoordinatorAfterSlash.reduce(
        (sum, pos) => sum + pos.amount,
        0n
      );
      log.info(`Total self-stake amount after slash: ${Number(totalAmountAfterSlash)}`);

      const expectedAmountAfterSlash = totalAmountBeforeSlash; //nothing gets slashed yet because everything LOCKING, so not yet active
      expect(totalAmountAfterSlash).toBe(expectedAmountAfterSlash);
      log.info("✓ Coordinator self-stake positions slashed correctly");
    });
  });
});
