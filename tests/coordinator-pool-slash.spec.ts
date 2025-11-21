import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, BN, Program, Wallet } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import {
  log,
  requestAirdrop,
  getCoordinatorPoolConfig,
  waitForConfirmation,
  StakingClient,
  getCoordinatorPoolConfigPDA,
} from "@crunchdao/sdk";
import { CoordinatorPool, Staking, StakingIDL, CoordinatorPoolIDL } from "@crunchdao/programs";
import { setupCoordinatorPoolProgram } from "./spec.utils";
import {
  REWARD_AUTHORITY_KEYPAIR,
  USER_KEYPAIR,
  COORDINATOR_KEYPAIR,
  initializeTestAccounts,
} from "./spec.accounts.initialize";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";

const COORDINATOR_POOL_PROGRAM_ID = new PublicKey(CoordinatorPoolIDL.address);
const STAKING_PROGRAM_ID = new PublicKey(StakingIDL.address);

// Constants
const SLASH_EVENT_SEED = "slash-event";
const DELEGATION_RECORD_SEED = "delegation-record";
const STAKING_ACCOUNT_SEED = "staking-account";
const STAKING_POSITIONS_SEED = "staking-positions";
const DEPOSIT_SEED = "deposit";
const COORDINATOR_POOL_CONFIG_SEED = "coordinator-pool-config";

describe("Coordinator Pool Slashing", () => {
  let coordinatorPoolProgram: Program<CoordinatorPool>;
  let userPoolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let slashCustody: PublicKey;
  let coordinatorPubkey: PublicKey;

  const createSlashEvent = async (
    program: Program<CoordinatorPool>,
    coordinator: PublicKey,
    index: BN,
    slashRatio: BN
  ) => {
    return await program.methods
      .createSlashEvent(coordinator, index, slashRatio)
      .accounts({
        coordinator,
      })
      .rpc();
  };

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();

    // Setup programs with different signers
    coordinatorPoolProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);
    userPoolProgram = await setupCoordinatorPoolProgram(USER_KEYPAIR);

    const stakingWallet = new Wallet(REWARD_AUTHORITY_KEYPAIR);
    const stakingProvider = new AnchorProvider(provider.connection, stakingWallet, provider.opts);
    stakingProgram = new Program<Staking>(StakingIDL, stakingProvider);

    // Request airdrops
    await requestAirdrop(provider.connection, REWARD_AUTHORITY_KEYPAIR.publicKey, 2);
    await requestAirdrop(provider.connection, USER_KEYPAIR.publicKey, 2);
    await requestAirdrop(provider.connection, COORDINATOR_KEYPAIR.publicKey, 2);

    coordinatorPubkey = COORDINATOR_KEYPAIR.publicKey;

    // Initialize test accounts
    await initializeTestAccounts({
      stakingProgram,
      poolProgram: coordinatorPoolProgram,
      provider,
      initializeStaking: true,
      initializePool: true,
      initializeSeasons: false,
    });

    // Get or create slash custody token account
    const config = await getCoordinatorPoolConfig(coordinatorPoolProgram);
    slashCustody = config.slashCustody;

    log.info("Test setup complete");
    log.info("Coordinator:", coordinatorPubkey.toBase58());
    log.info("Slash custody:", slashCustody.toBase58());
  }, 60000);

  describe("Slash Event Creation", () => {
    it("should allow reward authority to create a slash event", async () => {
      const slashRatio = 100000; // 10%
      const index = new BN(0);

      const [slashEventPDA] = PublicKey.findProgramAddressSync(
        [
          Buffer.from(SLASH_EVENT_SEED),
          coordinatorPubkey.toBuffer(),
          index.toArrayLike(Buffer, "be", 8),
        ],
        COORDINATOR_POOL_PROGRAM_ID
      );

      var tx = await createSlashEvent(
        coordinatorPoolProgram,
        coordinatorPubkey,
        index,
        new BN(slashRatio)
      );

      log.debug("Slash event creation tx:", tx);
      const slashEvent = await coordinatorPoolProgram.account.slashEvent.fetch(slashEventPDA);
      expect(slashEvent.slashRatio.toNumber()).toBe(slashRatio);
      expect(slashEvent.slashCustody.toBase58()).toBe(slashCustody.toBase58());
      expect(slashEvent.epoch.toNumber()).toBeGreaterThan(0);

      log.info("Created slash event at epoch:", slashEvent.epoch.toNumber());
    });

    it("should fail when non-authority tries to create slash event", async () => {
      const slashRatio = 50000; // 5%
      const index = new BN(1);

      const [slashEventPDA] = PublicKey.findProgramAddressSync(
        [
          Buffer.from(SLASH_EVENT_SEED),
          coordinatorPubkey.toBuffer(),
          index.toArrayLike(Buffer, "be", 8),
        ],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const [configPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(COORDINATOR_POOL_CONFIG_SEED)],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const config = await coordinatorPoolProgram.account.coordinatorPoolConfig.fetch(configPDA);

      await expect(async () => {
        await createSlashEvent(userPoolProgram, coordinatorPubkey, index, new BN(slashRatio));
      }).rejects.toThrow();
    });

    it("should fail when slash ratio exceeds 100%", async () => {
      const slashRatio = 1_000_001; // > 100%
      const index = new BN(1);

      const [slashEventPDA] = PublicKey.findProgramAddressSync(
        [
          Buffer.from(SLASH_EVENT_SEED),
          coordinatorPubkey.toBuffer(),
          index.toArrayLike(Buffer, "be", 8),
        ],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const [configPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(COORDINATOR_POOL_CONFIG_SEED)],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const config = await coordinatorPoolProgram.account.coordinatorPoolConfig.fetch(configPDA);

      await expect(async () => {
        await createSlashEvent(
          coordinatorPoolProgram,
          coordinatorPubkey,
          index,
          new BN(slashRatio)
        );
      }).rejects.toThrow("InvalidSlashRatio");
    });

    it("should fail when creating slash event with wrong index", async () => {
      const slashRatio = 50000; // 5%
      const wrongIndex = new BN(999); // Should be 1

      const [slashEventPDA] = PublicKey.findProgramAddressSync(
        [
          Buffer.from(SLASH_EVENT_SEED),
          coordinatorPubkey.toBuffer(),
          wrongIndex.toArrayLike(Buffer, "be", 8),
        ],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const [configPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(COORDINATOR_POOL_CONFIG_SEED)],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const config = await coordinatorPoolProgram.account.coordinatorPoolConfig.fetch(configPDA);

      await expect(async () => {
        await createSlashEvent(
          coordinatorPoolProgram,
          coordinatorPubkey,
          wrongIndex,
          new BN(slashRatio)
        );
      }).rejects.toThrow("InvalidSlashEventIndex");
    });
  });

  describe("Slash Execution - Sequential Processing", () => {
    let userStakeAccount: PublicKey;
    let userStakePositions: PublicKey;
    let userCustody: PublicKey;
    let delegationRecord: PublicKey;
    let stakingClient: StakingClient;

    beforeAll(async () => {
      // Derive user's stake account addresses
      [userStakeAccount] = PublicKey.findProgramAddressSync(
        [Buffer.from(STAKING_ACCOUNT_SEED), USER_KEYPAIR.publicKey.toBuffer()],
        STAKING_PROGRAM_ID
      );

      provider = anchor.AnchorProvider.env();
      const wallet = new Wallet(COORDINATOR_KEYPAIR);
      const customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);

      stakingClient = new StakingClient({
        connection: customProvider.connection,
        wallet,
      });

      await stakingClient.depositAmount(1_00n); // 1,000 tokens
      const userStakePositions = await stakingClient.getStakingPositionsAddress();
      [userCustody] = PublicKey.findProgramAddressSync(
        [Buffer.from(DEPOSIT_SEED), USER_KEYPAIR.publicKey.toBuffer()],
        STAKING_PROGRAM_ID
      );

      [delegationRecord] = PublicKey.findProgramAddressSync(
        [Buffer.from(DELEGATION_RECORD_SEED), userStakeAccount.toBuffer()],
        COORDINATOR_POOL_PROGRAM_ID
      );

      log.info("User stake account:", userStakeAccount.toBase58());
      log.info("User positions:", userStakePositions.toBase58());
      log.info("User custody:", userCustody.toBase58());
      log.info("Delegation record:", delegationRecord.toBase58());
    });

    it("should fail to execute slash event out of order", async () => {
      // Try to execute index 1 before index 0
      const wrongIndex = new BN(1);

      const [slashEventPDA] = PublicKey.findProgramAddressSync(
        [
          Buffer.from(SLASH_EVENT_SEED),
          coordinatorPubkey.toBuffer(),
          wrongIndex.toArrayLike(Buffer, "be", 8),
        ],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const [configPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(COORDINATOR_POOL_CONFIG_SEED)],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const [stakingConfigPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("staking-config")],
        STAKING_PROGRAM_ID
      );

      const config = await coordinatorPoolProgram.account.coordinatorPoolConfig.fetch(configPDA);

      await expect(async () => {
        await coordinatorPoolProgram.methods
          .slash(coordinatorPubkey, wrongIndex)
          .accounts({
            executor: REWARD_AUTHORITY_KEYPAIR.publicKey,
            coordinator: coordinatorPubkey,
            stakePositions: userStakePositions,
            stakeAccountOwner: USER_KEYPAIR.publicKey,
            slashCustody,
          })
          .rpc();
      }).rejects.toThrow("WrongSlashEventOrder");
    });
  });
});
