import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, BN, Program, Wallet } from "@coral-xyz/anchor";
import { PublicKey, Keypair } from "@solana/web3.js";
import {
  log,
  requestAirdrop,
  getCoordinatorPoolConfig,
  waitForConfirmation,
} from "@crunchdao/sdk";
import { CoordinatorPool, Staking, StakingIDL, CoordinatorPoolIDL } from "@crunchdao/programs";
import { setupCoordinatorPoolProgram, setupStakingProgram } from "./spec.utils";
import {
  REWARD_AUTHORITY_KEYPAIR,
  USER_KEYPAIR,
  COORDINATOR_KEYPAIR,
  initializeTestAccounts,
} from "./spec.accounts.initialize";
import { getAccount, TOKEN_PROGRAM_ID } from "@solana/spl-token";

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
  let rewardAuthorityProgram: Program<CoordinatorPool>;
  let userPoolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let userStakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let slashCustody: PublicKey;
  let coordinatorPubkey: PublicKey;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();

    // Setup programs with different signers
    rewardAuthorityProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);
    userPoolProgram = await setupCoordinatorPoolProgram(USER_KEYPAIR);

    const stakingWallet = new Wallet(REWARD_AUTHORITY_KEYPAIR);
    const stakingProvider = new AnchorProvider(
      provider.connection,
      stakingWallet,
      provider.opts
    );
    stakingProgram = new Program<Staking>(StakingIDL, stakingProvider);

    const userStakingWallet = new Wallet(USER_KEYPAIR);
    const userStakingProvider = new AnchorProvider(
      provider.connection,
      userStakingWallet,
      provider.opts
    );
    userStakingProgram = new Program<Staking>(StakingIDL, userStakingProvider);

    // Request airdrops
    await requestAirdrop(provider.connection, REWARD_AUTHORITY_KEYPAIR.publicKey, 2);
    await requestAirdrop(provider.connection, USER_KEYPAIR.publicKey, 2);
    await requestAirdrop(provider.connection, COORDINATOR_KEYPAIR.publicKey, 2);

    coordinatorPubkey = COORDINATOR_KEYPAIR.publicKey;

    // Initialize test accounts
    await initializeTestAccounts({
      stakingProgram,
      poolProgram: rewardAuthorityProgram,
      provider,
      initializeStaking: true,
      initializePool: true,
      initializeSeasons: false,
    });

    // Get or create slash custody token account
    const config = await getCoordinatorPoolConfig(rewardAuthorityProgram);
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

      const [configPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(COORDINATOR_POOL_CONFIG_SEED)],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const config = await rewardAuthorityProgram.account.coordinatorPoolConfig.fetch(configPDA);

      const tx = await rewardAuthorityProgram.methods
        .createSlashEvent(coordinatorPubkey, index, new BN(slashRatio))
        .accounts({
          rewardProgramAuthority: REWARD_AUTHORITY_KEYPAIR.publicKey,
          poolConfig: configPDA,
          coordinatorPoolData: config.coordinatorPoolData,
          coordinator: coordinatorPubkey,
          slashEvent: slashEventPDA,
          slashCustody,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .rpc();

      await waitForConfirmation(tx, provider.connection);

      const slashEvent = await rewardAuthorityProgram.account.slashEvent.fetch(slashEventPDA);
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

      const config = await rewardAuthorityProgram.account.coordinatorPoolConfig.fetch(configPDA);

      await expect(async () => {
        await userPoolProgram.methods
          .createSlashEvent(coordinatorPubkey, index, new BN(slashRatio))
          .accounts({
            rewardProgramAuthority: USER_KEYPAIR.publicKey,
            poolConfig: configPDA,
            coordinatorPoolData: config.coordinatorPoolData,
            coordinator: coordinatorPubkey,
            slashEvent: slashEventPDA,
            slashCustody,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .rpc();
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

      const config = await rewardAuthorityProgram.account.coordinatorPoolConfig.fetch(configPDA);

      await expect(async () => {
        await rewardAuthorityProgram.methods
          .createSlashEvent(coordinatorPubkey, index, new BN(slashRatio))
          .accounts({
            rewardProgramAuthority: REWARD_AUTHORITY_KEYPAIR.publicKey,
            poolConfig: configPDA,
            coordinatorPoolData: config.coordinatorPoolData,
            coordinator: coordinatorPubkey,
            slashEvent: slashEventPDA,
            slashCustody,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .rpc();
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

      const config = await rewardAuthorityProgram.account.coordinatorPoolConfig.fetch(configPDA);

      await expect(async () => {
        await rewardAuthorityProgram.methods
          .createSlashEvent(coordinatorPubkey, wrongIndex, new BN(slashRatio))
          .accounts({
            rewardProgramAuthority: REWARD_AUTHORITY_KEYPAIR.publicKey,
            poolConfig: configPDA,
            coordinatorPoolData: config.coordinatorPoolData,
            coordinator: coordinatorPubkey,
            slashEvent: slashEventPDA,
            slashCustody,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .rpc();
      }).rejects.toThrow("InvalidSlashEventIndex");
    });
  });

  describe("Slash Execution - Sequential Processing", () => {
    let userStakeAccount: PublicKey;
    let userStakePositions: PublicKey;
    let userCustody: PublicKey;
    let delegationRecord: PublicKey;

    beforeAll(async () => {
      // Derive user's stake account addresses
      [userStakeAccount] = PublicKey.findProgramAddressSync(
        [Buffer.from(STAKING_ACCOUNT_SEED), USER_KEYPAIR.publicKey.toBuffer()],
        STAKING_PROGRAM_ID
      );

      userStakePositions = PublicKey.createWithSeedSync(
        USER_KEYPAIR.publicKey,
        STAKING_POSITIONS_SEED,
        STAKING_PROGRAM_ID
      );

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

      const config = await rewardAuthorityProgram.account.coordinatorPoolConfig.fetch(configPDA);

      await expect(async () => {
        await rewardAuthorityProgram.methods
          .slash(coordinatorPubkey, wrongIndex)
          .accounts({
            executor: REWARD_AUTHORITY_KEYPAIR.publicKey,
            poolConfig: configPDA,
            coordinatorPoolData: config.coordinatorPoolData,
            coordinator: coordinatorPubkey,
            slashEvent: slashEventPDA,
            delegationRecord,
            stakingConfig: stakingConfigPDA,
            stakeAccount: userStakeAccount,
            stakePositions: userStakePositions,
            stakeAccountOwner: USER_KEYPAIR.publicKey,
            stakeAccountCustody: userCustody,
            slashCustody,
            stakingProgram: STAKING_PROGRAM_ID,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .rpc();
      }).rejects.toThrow("WrongSlashEventOrder");
    });
  });
});
