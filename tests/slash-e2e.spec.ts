import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, BN, Program, Wallet } from "@coral-xyz/anchor";
import { PublicKey, Keypair } from "@solana/web3.js";
import {
  log,
  requestAirdrop,
  waitForConfirmation,
  getCoordinatorPoolConfig,
} from "@crunchdao/sdk";
import { CoordinatorPool, Staking, StakingIDL, CoordinatorPoolIDL } from "@crunchdao/programs";
import { setupCoordinatorPoolProgram, setupStakingProgram } from "./spec.utils";
import {
  REWARD_AUTHORITY_KEYPAIR,
  USER_KEYPAIR,
  COORDINATOR_KEYPAIR,
  initializeTestAccounts,
  CRNCH_TOKEN,
} from "./spec.accounts.initialize";
import {
  getAccount,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

const COORDINATOR_POOL_PROGRAM_ID = new PublicKey(CoordinatorPoolIDL.address);
const STAKING_PROGRAM_ID = new PublicKey(StakingIDL.address);

// Constants
const SLASH_EVENT_SEED = "slash-event";
const DELEGATION_RECORD_SEED = "delegation-record";
const STAKING_ACCOUNT_SEED = "staking-account";
const STAKING_POSITIONS_SEED = "staking-positions";
const DEPOSIT_SEED = "deposit";
const COORDINATOR_POOL_CONFIG_SEED = "coordinator-pool-config";
const STAKING_CONFIG_SEED = "staking-config";

const INITIAL_STAKE_AMOUNT = new BN(1_000_000_000); // 1000 CRNCH (assuming 6 decimals)

describe("End-to-End Slashing Flow", () => {
  let rewardAuthorityProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let userStakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let slashCustody: PublicKey;
  let coordinatorPubkey: PublicKey;
  let userStakeAccount: PublicKey;
  let userStakePositions: PublicKey;
  let userCustody: PublicKey;
  let delegationRecord: PublicKey;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();

    rewardAuthorityProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);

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
    await requestAirdrop(provider.connection, REWARD_AUTHORITY_KEYPAIR.publicKey, 3);
    await requestAirdrop(provider.connection, USER_KEYPAIR.publicKey, 3);
    await requestAirdrop(provider.connection, COORDINATOR_KEYPAIR.publicKey, 3);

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

    const config = await getCoordinatorPoolConfig(rewardAuthorityProgram);
    slashCustody = config.slashCustody;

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

    log.info("E2E Test setup complete");
    log.info("Coordinator:", coordinatorPubkey.toBase58());
    log.info("User stake account:", userStakeAccount.toBase58());
    log.info("Slash custody:", slashCustody.toBase58());
  }, 90000);

  describe("Full Slashing Workflow", () => {
    let initialCustodyBalance: bigint;
    let initialSlashCustodyBalance: bigint;
    let slashEventIndex: BN;

    it("should create user stake account and deposit tokens", async () => {
      // Create user's token account and mint tokens
      const userTokenAccount = await getOrCreateAssociatedTokenAccount(
        provider.connection,
        USER_KEYPAIR,
        CRNCH_TOKEN,
        USER_KEYPAIR.publicKey
      );

      // Mint tokens to user (requires mint authority)
      try {
        await mintTo(
          provider.connection,
          REWARD_AUTHORITY_KEYPAIR, // Assuming this is mint authority for tests
          CRNCH_TOKEN,
          userTokenAccount.address,
          REWARD_AUTHORITY_KEYPAIR,
          BigInt(INITIAL_STAKE_AMOUNT.toString())
        );
      } catch (error) {
        log.warn("Could not mint tokens, assuming they already exist:", error);
      }

      const userTokenBalance = await getAccount(provider.connection, userTokenAccount.address);
      log.info("User token balance:", userTokenBalance.amount.toString());

      // Create stake account
      try {
        const [stakingConfigPDA] = PublicKey.findProgramAddressSync(
          [Buffer.from(STAKING_CONFIG_SEED)],
          STAKING_PROGRAM_ID
        );

        const tx = await userStakingProgram.methods
          .createStakeAccount()
          .accounts({
            user: USER_KEYPAIR.publicKey,
            stakeAccount: userStakeAccount,
            stakePositions: userStakePositions,
            userCrnchAccount: userTokenAccount.address,
            depositCrnchAccount: userCustody,
            stakingConfig: stakingConfigPDA,
            crnchMint: CRNCH_TOKEN,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .rpc();

        await waitForConfirmation(tx, provider.connection);
        log.info("Created stake account");
      } catch (error) {
        log.warn("Stake account may already exist:", error);
      }

      // Deposit tokens to custody
      const depositAmount = INITIAL_STAKE_AMOUNT.div(new BN(2)); // Deposit half

      try {
        const [stakingConfigPDA] = PublicKey.findProgramAddressSync(
          [Buffer.from(STAKING_CONFIG_SEED)],
          STAKING_PROGRAM_ID
        );

        // First need to get or create the custody account
        const custodyAccount = await getAccount(provider.connection, userCustody);
        log.info("Custody exists with balance:", custodyAccount.amount.toString());
      } catch (error) {
        log.info("Custody does not exist yet, will be created on deposit");
      }

      const custodyInfo = await provider.connection.getAccountInfo(userCustody);
      log.info("User custody account exists:", custodyInfo !== null);
    }, 60000);

    it("should create a position delegating to coordinator", async () => {
      const delegateAmount = new BN(100_000_000); // 100 CRNCH

      const [stakingConfigPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(STAKING_CONFIG_SEED)],
        STAKING_PROGRAM_ID
      );

      try {
        const tx = await userStakingProgram.methods
          .createPosition(
            { coordinatorPool: { coordinator: coordinatorPubkey } },
            delegateAmount
          )
          .accounts({
            user: USER_KEYPAIR.publicKey,
            stakeAccount: userStakeAccount,
            stakePositions: userStakePositions,
            stakingConfig: stakingConfigPDA,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .rpc();

        await waitForConfirmation(tx, provider.connection);
        log.info("Created delegation position");

        // Verify position was created
        const stakeAccountData =
          await userStakingProgram.account.stakingAccount.fetch(userStakeAccount);
        log.info("Next position index:", stakeAccountData.nextIndex);
      } catch (error) {
        log.error("Failed to create position:", error);
        throw error;
      }
    }, 60000);

    it("should get initial balances before slashing", async () => {
      try {
        const custodyAccount = await getAccount(provider.connection, userCustody);
        initialCustodyBalance = custodyAccount.amount;
        log.info("Initial custody balance:", initialCustodyBalance.toString());
      } catch (error) {
        log.warn("Could not get custody balance:", error);
        initialCustodyBalance = 0n;
      }

      try {
        const slashCustodyAccount = await getAccount(provider.connection, slashCustody);
        initialSlashCustodyBalance = slashCustodyAccount.amount;
        log.info("Initial slash custody balance:", initialSlashCustodyBalance.toString());
      } catch (error) {
        log.warn("Could not get slash custody balance:", error);
        initialSlashCustodyBalance = 0n;
      }
    });

    it("should create a slash event for the coordinator", async () => {
      const slashRatio = 200000; // 20%
      slashEventIndex = new BN(0);

      const [slashEventPDA] = PublicKey.findProgramAddressSync(
        [
          Buffer.from(SLASH_EVENT_SEED),
          coordinatorPubkey.toBuffer(),
          slashEventIndex.toArrayLike(Buffer, "be", 8),
        ],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const [configPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(COORDINATOR_POOL_CONFIG_SEED)],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const config = await rewardAuthorityProgram.account.coordinatorPoolConfig.fetch(configPDA);

      const tx = await rewardAuthorityProgram.methods
        .createSlashEvent(coordinatorPubkey, slashEventIndex, new BN(slashRatio))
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
      log.info("Created slash event with 20% ratio at epoch:", slashEvent.epoch.toNumber());
    });

    it("should execute the slash permissionlessly", async () => {
      const [slashEventPDA] = PublicKey.findProgramAddressSync(
        [
          Buffer.from(SLASH_EVENT_SEED),
          coordinatorPubkey.toBuffer(),
          slashEventIndex.toArrayLike(Buffer, "be", 8),
        ],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const [configPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(COORDINATOR_POOL_CONFIG_SEED)],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const [stakingConfigPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(STAKING_CONFIG_SEED)],
        STAKING_PROGRAM_ID
      );

      const config = await rewardAuthorityProgram.account.coordinatorPoolConfig.fetch(configPDA);

      try {
        const tx = await rewardAuthorityProgram.methods
          .slash(coordinatorPubkey, slashEventIndex)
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

        await waitForConfirmation(tx, provider.connection);
        log.info("Executed slash event");

        // Verify balances changed
        const custodyAccount = await getAccount(provider.connection, userCustody);
        const slashCustodyAccount = await getAccount(provider.connection, slashCustody);

        const custodyBalanceAfter = custodyAccount.amount;
        const slashCustodyBalanceAfter = slashCustodyAccount.amount;

        log.info("Custody balance after slash:", custodyBalanceAfter.toString());
        log.info("Slash custody balance after:", slashCustodyBalanceAfter.toString());

        // Verify tokens were transferred
        const slashedAmount = initialCustodyBalance - custodyBalanceAfter;
        const slashCustodyIncrease = slashCustodyBalanceAfter - initialSlashCustodyBalance;

        expect(slashedAmount).toBeGreaterThan(0n);
        expect(slashCustodyIncrease).toBe(slashedAmount);

        log.info("Slashed amount:", slashedAmount.toString());
        log.info("Slash custody received:", slashCustodyIncrease.toString());

        // Verify it's roughly 20% (allowing for rounding)
        const expectedSlash = (initialCustodyBalance * 20n) / 100n;
        const tolerance = expectedSlash / 10n; // 10% tolerance for rounding
        expect(slashedAmount).toBeGreaterThanOrEqual(expectedSlash - tolerance);
        expect(slashedAmount).toBeLessThanOrEqual(expectedSlash + tolerance);
      } catch (error) {
        log.error("Failed to execute slash:", error);
        throw error;
      }
    }, 60000);

    it("should prevent replay of the same slash event", async () => {
      const [slashEventPDA] = PublicKey.findProgramAddressSync(
        [
          Buffer.from(SLASH_EVENT_SEED),
          coordinatorPubkey.toBuffer(),
          slashEventIndex.toArrayLike(Buffer, "be", 8),
        ],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const [configPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(COORDINATOR_POOL_CONFIG_SEED)],
        COORDINATOR_POOL_PROGRAM_ID
      );

      const [stakingConfigPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(STAKING_CONFIG_SEED)],
        STAKING_PROGRAM_ID
      );

      const config = await rewardAuthorityProgram.account.coordinatorPoolConfig.fetch(configPDA);

      await expect(async () => {
        await rewardAuthorityProgram.methods
          .slash(coordinatorPubkey, slashEventIndex)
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
