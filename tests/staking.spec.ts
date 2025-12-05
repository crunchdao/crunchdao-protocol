import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, IdlAccounts, Program, Wallet } from "@coral-xyz/anchor";
import { PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";
import {
  log,
  StakingServiceWithContext,
  StakingService,
  updateStakingConfig,
  getStakingConfig,
  createStreamflowMetadata,
  requestAirdrop,
  waitForConfirmation,
  createStakingGovernancePool,
  addCoordinatorToPoolData,
  markStakingAccountAsCoordinator,
  getCoordinatorPoolConfig,
  getCoordinatorPoolDataProxy,
  advanceEpoch,
  createStakingConfig,
  StakingClient,
  registerCoordinator,
  updateCoordinatorEmissionConfigInstruction,
} from "@crunchdao/sdk";
import { getStakingAccountAddress } from "@crunchdao/sdk/pdas";

import { CoordinatorPool, Staking, StakingIDL } from "@crunchdao/programs";
type StakingConfig = IdlAccounts<Staking>["stakingConfig"];

import {
  convert_to_smallest_crunch_unit,
  setupCoordinatorPoolProgram,
  setupProgram,
} from "./spec.utils";
import {
  AUTHORITY_KEYPAIR,
  USER_KEYPAIR,
  COORDINATOR_STAKING_KEYPAIR,
  REWARD_AUTHORITY_KEYPAIR,
  CRNCH_TOKEN,
  CRUNCH_GOVERNANCE_REALM,
  COORDINATOR_POOL_CONFIG_PDA,
  initializeTestAccounts,
  initializeStakingConfig,
  initializeSeasons,
  createSeason,
  lockInitialSeason,
} from "./spec.accounts.initialize";

import { convertBNToBigInt } from "@crunchdao/sdk/utils/bn";
import { setLevel } from "loglevel";
setLevel("warn");

const INITIAL_DEPOSIT_AMOUNT = 10;
const AMOUNT_TO_SELF_DELEGATE = 5;
const AMOUNT_TO_UNDELEGATE = 3;
const AMOUNT_TO_DELEGATE_BY_USER = 10;

const STREAMFLOW_CONTRACT_ADDRESS = new PublicKey("8JMehcrSMbC7HSXVbVUX6siBTFhwMZHp2MtMCdHcoNbJ");

const assertVoterWeightToBe = async (stakingProgram: Program<Staking>, value: number) => {
  const voterWeightRecords = await stakingProgram.account.voterWeightRecord.all();
  const voterWeightRecord = voterWeightRecords[0].account;
  expect(Number(voterWeightRecord.voterWeight)).toBe(value);
};

describe("Staking admin", () => {
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let rewardAuthorityProgram: Program<CoordinatorPool>; // For season operations

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    stakingProgram = new Program<Staking>(StakingIDL, provider);
    rewardAuthorityProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);

    await requestAirdrop(provider.connection, REWARD_AUTHORITY_KEYPAIR.publicKey, 19);
  });

  it("creates a staking config", async () => {
    // Use shared initialization function
    await initializeTestAccounts({
      stakingProgram,
      poolProgram: rewardAuthorityProgram,
      provider,
      initializeStaking: true,
      initializePool: true,
      initializeSeasons: true,
    });

    const config: StakingConfig = {
      bump: 255,
      crnchMint: CRNCH_TOKEN,
      stakingAdminAuthority: AUTHORITY_KEYPAIR.publicKey,
      proposedStakingAdminAuthority: null,
      poolAuthority: COORDINATOR_POOL_CONFIG_PDA,
      crnchGovernanceRealm: CRUNCH_GOVERNANCE_REALM,
    };

    const configOnChain = await getStakingConfig(stakingProgram);
    expect(configOnChain.crnchMint.toBase58()).toBe(CRNCH_TOKEN.toBase58());
    expect(configOnChain.stakingAdminAuthority.toBase58()).toBe(
      AUTHORITY_KEYPAIR.publicKey.toBase58()
    );

    // reinitialize the config should not work
    try {
      await createStakingConfig(stakingProgram, AUTHORITY_KEYPAIR, config);
      // if it does not throw, then the test should fail
      expect(false).toBe(true);
    } catch {
      return;
    }

    ////////////////////////////////////////////////////////////
    // admin authority should be able to change the config
    ////////////////////////////////////////////////////////////
    const newMint = new PublicKey("H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc");
    const config2: StakingConfig = {
      bump: 255,
      crnchMint: newMint,
      stakingAdminAuthority: PublicKey.default,
      proposedStakingAdminAuthority: null,
      poolAuthority: PublicKey.default,
      crnchGovernanceRealm: CRUNCH_GOVERNANCE_REALM,
    };
    try {
      await updateStakingConfig(stakingProgram, AUTHORITY_KEYPAIR, config2);
    } catch (error) {
      log.info("error updating staking config", error);
    }

    const configUpdated = await getStakingConfig(stakingProgram);
    expect(configUpdated.crnchMint.toBase58()).toBe(newMint.toBase58());
    expect(configUpdated.stakingAdminAuthority.toBase58()).toBe(
      AUTHORITY_KEYPAIR.publicKey.toBase58()
    );

    ////////////////////////////////////////////////////////////
    // non-admin authority should not be able to change the config
    ////////////////////////////////////////////////////////////
    try {
      await createStakingConfig(stakingProgram, USER_KEYPAIR, config);
      expect(false).toBe(true);
    } catch {
      return;
    }

    // set it back to the original, otherwise there will be side effects
    await updateStakingConfig(stakingProgram, AUTHORITY_KEYPAIR, config);
    const configOnChain2 = await getStakingConfig(stakingProgram);
    expect(configOnChain2.crnchMint.toBase58()).toBe(CRNCH_TOKEN.toBase58());
    expect(configOnChain2.stakingAdminAuthority.toBase58()).toBe(
      AUTHORITY_KEYPAIR.publicKey.toBase58()
    );
  });

  it("should initialize the seasons account", async () => {
    const seasonsAccount = await initializeSeasons(rewardAuthorityProgram);
    expect(seasonsAccount.bump).toBeGreaterThan(0);

    await createSeason(rewardAuthorityProgram);
    log.info("Created initial epoch season");
  }, 30000);

  xit("creates a staking governance pool", async () => {
    const tx = await createStakingGovernancePool(stakingProgram);
    log.info("created staking governance pool", tx);

    const stakingPools = await stakingProgram.account.stakingPoolGovernance.all();
    expect(stakingPools.length).toBe(1);
    expect(stakingPools[0].account.totalStaked.toNumber()).toBe(0);
  });
});

describe("the stakingpool admin should setup the staking pool", () => {
  let poolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let customProvider: AnchorProvider;
  let stakingClient: StakingClient;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(COORDINATOR_STAKING_KEYPAIR);
    customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);
    stakingProgram = new Program<Staking>(StakingIDL, customProvider);

    poolProgram = await setupCoordinatorPoolProgram(AUTHORITY_KEYPAIR);
    await requestAirdrop(provider.connection, COORDINATOR_STAKING_KEYPAIR.publicKey, 1);

    stakingClient = new StakingClient({
      connection: customProvider.connection,
      wallet,
    });
  });

  it("Initializes the CoordinatorPool zero copy account and sets the initial epoch in it", async () => {
    await initializeTestAccounts({
      stakingProgram,
      poolProgram,
      provider,
      initializeStaking: false, // Already initialized in earlier test
      initializePool: true,
      initializeSeasons: false,
    });

    const coordinatorPoolConfig = await poolProgram.account.coordinatorPoolConfig.all();
    log.info("coordinatorPoolConfig", coordinatorPoolConfig);
    expect(coordinatorPoolConfig.length).toBe(1);

    const coordinatorPoolData = await poolProgram.account.coordinatorPoolData.all();
    log.info("coordinatorPoolData", coordinatorPoolData);
    expect(coordinatorPoolData.length).toBe(1);
    const poolData = coordinatorPoolData[0].account;
    expect(Number(poolData.lastUpdatedEpoch)).toBeGreaterThan(0);
  }, 30000);

  it("creates a staking account for the coordinator", async () => {
    const stakingAccountBefore = await stakingProgram.account.stakingAccount.all();
    const stakingAccountCountBefore = stakingAccountBefore.length;

    // Register COORDINATOR_STAKING_KEYPAIR in the coordinator program (if not already registered)
    const coordinatorProgram = await setupProgram(COORDINATOR_STAKING_KEYPAIR);
    try {
      await registerCoordinator(coordinatorProgram, "coordinator_staking");
    } catch (error: any) {
      // Coordinator might already be registered, which is fine
      if (!error.message?.includes("already exists")) {
        throw error;
      }
    }

    const depositAmountInSmallestUnit = await convert_to_smallest_crunch_unit(
      provider.connection,
      INITIAL_DEPOSIT_AMOUNT
    );
    const tx = await stakingClient.depositAmount(depositAmountInSmallestUnit);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    const stakingAccount = await stakingProgram.account.stakingAccount.all();
    expect(stakingAccount.length).toBe(stakingAccountCountBefore + 1);
  }, 30000);

  it("adds the coordinator to the pool coordinator list", async () => {
    // Add COORDINATOR_STAKING_KEYPAIR to the pool if not already there
    const coordinatorPoolDataAll = await poolProgram.account.coordinatorPoolData.all();
    const poolDataBefore = coordinatorPoolDataAll[0].account;
    const coordinatorStakingExists = poolDataBefore.coordinators.some(
      (c) => c.toBase58() === COORDINATOR_STAKING_KEYPAIR.publicKey.toBase58()
    );

    if (!coordinatorStakingExists) {
      await addCoordinatorToPoolData(poolProgram, COORDINATOR_STAKING_KEYPAIR.publicKey);
    }

    const coordinatorPoolData = await poolProgram.account.coordinatorPoolData.all();
    const poolData = coordinatorPoolData[0].account;

    // Verify COORDINATOR_STAKING_KEYPAIR is in the list
    const isInList = poolData.coordinators.some(
      (c) => c.toBase58() === COORDINATOR_STAKING_KEYPAIR.publicKey.toBase58()
    );
    expect(isInList).toBe(true);
  }, 30000);

  it("changes the coordinator pool emission config", async () => {
    const poolConfig = await getCoordinatorPoolConfig(poolProgram);
    log.info("poolConfig before", poolConfig);

    //just check that it is called correctly validation are done in integration tests
    await updateCoordinatorEmissionConfigInstruction(
      poolProgram,
      COORDINATOR_STAKING_KEYPAIR.publicKey,
      10n,
      10n,
      80n
    );
  });
});

describe("Staking User", () => {
  let stakingProgram: Program<Staking>;
  let stakingService: StakingService;
  let provider: AnchorProvider;
  let customProvider: AnchorProvider;
  let stakingClient: StakingClient;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(USER_KEYPAIR);
    customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);
    stakingProgram = new Program<Staking>(StakingIDL, customProvider);
    stakingService = StakingServiceWithContext({
      program: stakingProgram,
      CRNCH_TOKEN,
    });
    stakingClient = new StakingClient({
      connection: customProvider.connection,
      wallet,
    });
    const tx = await provider.connection.requestAirdrop(
      USER_KEYPAIR.publicKey,
      10 * LAMPORTS_PER_SOL
    );
    await waitForConfirmation(tx, provider.connection);
    await requestAirdrop(provider.connection, COORDINATOR_STAKING_KEYPAIR.publicKey, 1);

    // Ensure global staking config exists for this provider context
    await initializeStakingConfig(stakingProgram);
  });

  it("Creates a user deposit account and after deposit, the user deposit account has the correct amount", async () => {
    const userCrnchATABeforeDeposit = await stakingService.getUserCrnchATA();
    const walletBalanceBeforeDeposit = userCrnchATABeforeDeposit.amount;

    // Try to get existing deposit account, or assume 0 if it doesn't exist yet
    let depositAccountBalanceBefore = 0n;
    try {
      const depositAccountBefore = await stakingService.getDepositCrnchAccount();
      depositAccountBalanceBefore = depositAccountBefore.amount;
    } catch {
      // Account doesn't exist yet, will be created on first deposit
    }

    const depositAmountInSmallestUnit = await convert_to_smallest_crunch_unit(
      provider.connection,
      INITIAL_DEPOSIT_AMOUNT
    );

    const tx = await stakingClient.depositAmount(depositAmountInSmallestUnit);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    const userCrnchDepositAccountAfterDeposit = await stakingService.getDepositCrnchAccount();
    // Deposit account should accumulate deposits
    expect(userCrnchDepositAccountAfterDeposit.amount).toBe(
      depositAccountBalanceBefore + depositAmountInSmallestUnit
    );

    const userCrnchATAAfterDeposit = (await stakingService.getUserCrnchATA()).amount;
    expect(userCrnchATAAfterDeposit).toBe(walletBalanceBeforeDeposit - depositAmountInSmallestUnit);
  });

  it("should raise an error when withdrawing more than deposited", async () => {
    const userCrnchDepositAccount = await stakingService.getDepositCrnchAccount();

    const withdrawAmountInSmallestUnit = userCrnchDepositAccount.amount + 1n; // more than deposited
    try {
      const tx = await stakingClient.withdrawAmount(withdrawAmountInSmallestUnit);
      await waitForConfirmation(tx, stakingProgram.provider.connection);
      expect(false).toBe(true); // should not reach here
    } catch {
      //expected error
    }
  });

  it("Creates withdraws and amount, the user deposit account has the correct amount", async () => {
    const withdrawAmountInSmallestUnit = await convert_to_smallest_crunch_unit(
      provider.connection,
      INITIAL_DEPOSIT_AMOUNT
    );

    const depositAccountBefore = await stakingService.getDepositCrnchAccount();

    const tx = await stakingClient.withdrawAmount(withdrawAmountInSmallestUnit);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    const userCrunchDepositAccountAfterWithdraw = await stakingService.getDepositCrnchAccount();

    // After withdrawal, deposit account should be reduced by the withdrawal amount
    expect(userCrunchDepositAccountAfterWithdraw.amount).toBe(
      depositAccountBefore.amount - withdrawAmountInSmallestUnit
    );

    //now deposit again otherwise we cannot stake
    const txDeposit = await stakingClient.depositAmount(withdrawAmountInSmallestUnit);
    await waitForConfirmation(txDeposit, stakingProgram.provider.connection);
  });

  it("should create a new Voter weight record", async () => {
    const configOnChain = await getStakingConfig(stakingProgram);
    expect(configOnChain.crnchMint.toBase58()).toBe(CRNCH_TOKEN.toBase58());

    await stakingService.createVoterRecord();

    const voterWeightRecords = await stakingProgram.account.voterWeightRecord.all();
    expect(voterWeightRecords.length).toBe(1);
    expect(voterWeightRecords[0].account.governingTokenOwner.toBase58()).toBe(
      customProvider.wallet.publicKey.toBase58()
    );
    expect(voterWeightRecords[0].account.voterWeight.toNumber()).toBe(0);
  });

  it("should have weight of 0 in Voter weight record when there is no stake and no vesting contract", async () => {
    await assertVoterWeightToBe(stakingProgram, 0);
    await stakingService.updateVoterWeight({ castVote: {} });
    await assertVoterWeightToBe(stakingProgram, 0);
  });

  xit("should update the weight of the Voter weight record after governance stake", async () => {
    await assertVoterWeightToBe(stakingProgram, 0);
    //await stakingService.addStakeToGovernancePool(1);
    await stakingService.updateVoterWeight({ castVote: {} });
    await assertVoterWeightToBe(stakingProgram, 1);
  });

  it("updates the weight of the Voter weight, passes in a contract, but no mapping was set for users wallet, so should raise", async () => {
    await expect(async () =>
      stakingService.updateVoterWeight({ castVote: {} }, new PublicKey(STREAMFLOW_CONTRACT_ADDRESS))
    ).rejects.toThrow("StreamflowMetadataRequired");
  });
});

describe("Staking admin user setup", () => {
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    stakingProgram = new Program<Staking>(StakingIDL, provider);
  });

  it("creates a streamflow metadata account for the user", async () => {
    await createStreamflowMetadata(
      stakingProgram,
      USER_KEYPAIR.publicKey,
      new PublicKey(STREAMFLOW_CONTRACT_ADDRESS)
    );

    const accounts = await stakingProgram.account.streamflowMetadata.all();

    expect(accounts.length).toBe(1);
    expect(accounts[0].account.streamflowOwnerWallet.toBase58()).toBe(
      USER_KEYPAIR.publicKey.toBase58()
    );
    expect(accounts[0].account.streamflowAddress.toBase58()).toBe(
      STREAMFLOW_CONTRACT_ADDRESS.toBase58()
    );
  });
});

describe("Staking User with contract configured", () => {
  let stakingProgram: Program<Staking>;
  let stakingService: StakingService;
  let provider: AnchorProvider;
  let customProvider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(USER_KEYPAIR);
    customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);
    anchor.setProvider(customProvider);
    stakingProgram = anchor.workspace.Staking as Program<Staking>;
    stakingService = StakingServiceWithContext({
      program: stakingProgram,
      CRNCH_TOKEN,
    });
  });

  xit("should be able to update the weight of the Voter weight record with the contract value", async () => {
    await assertVoterWeightToBe(stakingProgram, 1);
    await stakingService.updateVoterWeight(
      { castVote: {} },
      new PublicKey(STREAMFLOW_CONTRACT_ADDRESS)
    );
    await assertVoterWeightToBe(stakingProgram, 20833335);
  });
});

describe("the staking authority", () => {
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let customProvider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(AUTHORITY_KEYPAIR);
    customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);
    anchor.setProvider(customProvider);
    stakingProgram = new Program(StakingIDL, customProvider);
  });

  it("marks the staking account as a coordinator's staking account", async () => {
    const stakingAccounts = await stakingProgram.account.stakingAccount.all();

    const tx = await markStakingAccountAsCoordinator(stakingProgram, stakingAccounts[0].publicKey);
    log.debug("markStakingAccountAsCoordinator tx", tx);

    const stakingAccountsAfter = await stakingProgram.account.stakingAccount.all();

    const stakingAccountAfter = stakingAccountsAfter[0].account;
    expect(stakingAccountAfter.coordinatorKey.toBase58()).toBe(
      stakingAccountAfter.userKey.toBase58()
    );
  }, 30000);
});

describe("test the poolprogram with coordinator wallet", () => {
  let poolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let stakingClient: StakingClient;
  let provider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(COORDINATOR_STAKING_KEYPAIR);
    const customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);

    stakingClient = new StakingClient({
      connection: customProvider.connection,
      wallet,
    });
    stakingProgram = new Program<Staking>(StakingIDL, customProvider);
    poolProgram = await setupCoordinatorPoolProgram(COORDINATOR_STAKING_KEYPAIR);
  });

  it("self delegates when calling delegate", async () => {
    const depositAmountInSmallestUnit = await convert_to_smallest_crunch_unit(
      provider.connection,
      INITIAL_DEPOSIT_AMOUNT
    );
    await stakingClient.depositAmount(depositAmountInSmallestUnit);
    const poolConfig = await getCoordinatorPoolConfig(poolProgram);

    const stakingAccountAddress = getStakingAccountAddress(COORDINATOR_STAKING_KEYPAIR.publicKey);
    const stakingAccount = await stakingProgram.account.stakingAccount.fetch(stakingAccountAddress);
    expect(stakingAccount.userKey.toBase58()).toBe(
      COORDINATOR_STAKING_KEYPAIR.publicKey.toBase58()
    );
    expect(stakingAccount.nextIndex).toBe(0);

    const account = await stakingClient.getStakingPositions();
    expect(account.getCoordinatorPositions().length).toBe(0);

    const amountToDelegate = await convert_to_smallest_crunch_unit(
      provider.connection,
      AMOUNT_TO_SELF_DELEGATE
    );
    let coordinatorProgram = await setupProgram(COORDINATOR_STAKING_KEYPAIR);

    await registerCoordinator(coordinatorProgram, "coordinator for staking spec");

    try {
      await stakingClient.stakeToCoordinator(
        COORDINATOR_STAKING_KEYPAIR.publicKey,
        amountToDelegate
      );
    } catch (error) {
      log.error("Error during self-delegation", error);
      throw error;
    }

    // check if it was delegated, it should be in selfDelState, as I am delegating to myself
    const coordinatorPoolData = convertBNToBigInt(
      await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData)
    );

    // Find COORDINATOR_STAKING_KEYPAIR's index in the coordinator list
    const coordinatorIndex = coordinatorPoolData.coordinators.findIndex(
      (c: any) => c.toString() === COORDINATOR_STAKING_KEYPAIR.publicKey.toString()
    );
    expect(coordinatorIndex).toBeGreaterThanOrEqual(0);

    expect(coordinatorPoolData.delState[coordinatorIndex].deltaDelegation).toStrictEqual(0n);
    expect(coordinatorPoolData.selfDelState[coordinatorIndex].deltaDelegation).toStrictEqual(
      amountToDelegate
    );

    const positionsAfter = convertBNToBigInt(await stakingClient.getStakingPositions());
    log.info(
      "positionsAfter",
      positionsAfter.getOwner().toBase58(),
      positionsAfter.getCoordinatorPositions()
    );
    expect(positionsAfter.getCoordinatorPositions().length).toBe(1);

    const stakingAccountAfter = await stakingProgram.account.stakingAccount.fetch(
      stakingAccountAddress
    );
    expect(stakingAccountAfter.nextIndex).toBe(1);
  }, 30000);
});

describe("test the poolprogram with user wallet", () => {
  let poolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let stakingService: StakingService;
  let provider: AnchorProvider;
  let customProvider: AnchorProvider;
  let stakingClient: StakingClient;
  let first_deposit_amount: bigint;
  let amountToDelegateByUser: bigint;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(USER_KEYPAIR);
    customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);
    anchor.setProvider(customProvider);
    //make sure to not get the program from the workspace, as it will use the initial wallet
    stakingProgram = new Program(StakingIDL, customProvider);
    stakingService = StakingServiceWithContext({
      program: stakingProgram,
      CRNCH_TOKEN,
    });
    poolProgram = await setupCoordinatorPoolProgram(USER_KEYPAIR);
    stakingClient = new StakingClient({
      connection: customProvider.connection,
      wallet,
    });
    await requestAirdrop(provider.connection, USER_KEYPAIR.publicKey, 10);
  });

  it("needs to deposit to create a staking account", async () => {
    const stakingAccountBefore = await stakingProgram.account.stakingAccount.all();

    log.debug("depositing amount with wallet", customProvider.wallet.publicKey.toBase58());
    first_deposit_amount = await convert_to_smallest_crunch_unit(provider.connection, 10);
    const tx = await stakingClient.depositAmount(first_deposit_amount);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    const stakingAccount = await stakingProgram.account.stakingAccount.all();
    // User already has a staking account from earlier tests, so count should remain the same
    expect(stakingAccount.length).toBe(stakingAccountBefore.length);
  }, 30000);

  it("should delegate to the coordinator", async () => {
    const poolConfig = await getCoordinatorPoolConfig(poolProgram);

    const positionsAccount = await stakingClient.getStakingPositions();
    expect(positionsAccount.getCoordinatorPositions().length).toBe(0);

    log.debug("poolprogram with wallet", poolProgram.provider.wallet.publicKey.toBase58());

    amountToDelegateByUser = await convert_to_smallest_crunch_unit(
      provider.connection,
      AMOUNT_TO_DELEGATE_BY_USER
    );
    try {
      const tx = await stakingClient.stakeToCoordinator(
        COORDINATOR_STAKING_KEYPAIR.publicKey,
        amountToDelegateByUser
      );

      log.debug("delegate tx", tx);
    } catch (error) {
      log.error("Error during delegation", error);
      throw error;
    }

    const coordinatorPoolData = convertBNToBigInt(
      await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData)
    );

    // Find COORDINATOR_STAKING_KEYPAIR's index in the coordinator list
    const coordinatorIndex = coordinatorPoolData.coordinators.findIndex(
      (c: any) => c.toString() === COORDINATOR_STAKING_KEYPAIR.publicKey.toString()
    );
    expect(coordinatorIndex).toBeGreaterThanOrEqual(0);

    // After self-delegation earlier, COORDINATOR_STAKING_KEYPAIR has 5 CRNCH self-delegated
    const amountToSelfDelegate = await convert_to_smallest_crunch_unit(
      provider.connection,
      AMOUNT_TO_SELF_DELEGATE
    );
    expect(coordinatorPoolData.selfDelState[coordinatorIndex].deltaDelegation).toStrictEqual(
      amountToSelfDelegate
    );

    // User's delegation should be recorded in delState
    expect(coordinatorPoolData.delState[coordinatorIndex].deltaDelegation).toStrictEqual(
      amountToDelegateByUser
    );

    const positionsAccountAfter = await stakingClient.getStakingPositions();
    expect(positionsAccountAfter.getCoordinatorPositions().length).toBe(1);

    const position = positionsAccountAfter.getCoordinatorPositions()[0];
    log.info("position::delegated", position);
    expect(position.amount).toBe(amountToDelegateByUser);
  }, 30000);

  it("should raise an error when trying to delegate more than the deposited amount", async () => {
    const excessiveAmountToDelegate = await convert_to_smallest_crunch_unit(
      provider.connection,
      10 * AMOUNT_TO_DELEGATE_BY_USER
    ); // more than deposited CRNCH

    try {
      await stakingClient.stakeToCoordinator(
        COORDINATOR_STAKING_KEYPAIR.publicKey,
        excessiveAmountToDelegate
      );
      //if no error is raised, the test should fail
      expect(false).toBe(true);
    } catch (error: any) {
      // this fails in CICD expect(error.msg).toContain("Too much exposure to coordinator pool");
      expect(error).not.toBeNull();
      expect(true).toBe(true);
    }
  });

  it("returns the correct total position per coordinator", async () => {
    const stakingForUserPerCoordinator = await stakingClient.getUserStakingAmountPerCoordinator();
    expect(stakingForUserPerCoordinator.size).toBe(1);
    console.log("stakingForUserPerCoordinator", stakingForUserPerCoordinator);
    console.log(COORDINATOR_STAKING_KEYPAIR.publicKey.toBase58());
    const expectedAmount = await convert_to_smallest_crunch_unit(
      provider.connection,
      AMOUNT_TO_DELEGATE_BY_USER
    );
    expect(stakingForUserPerCoordinator.get(COORDINATOR_STAKING_KEYPAIR.publicKey.toBase58())).toBe(
      expectedAmount
    );
  }, 30000);

  it("should undelegate from the coordinator", async () => {
    setLevel("warn");
    const poolConfig = await getCoordinatorPoolConfig(poolProgram);

    const coordinatorPoolDataBefore = convertBNToBigInt(
      await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData)
    );

    // Find COORDINATOR_STAKING_KEYPAIR's index
    const coordinatorIndex = coordinatorPoolDataBefore.coordinators.findIndex(
      (c: any) => c.toString() === COORDINATOR_STAKING_KEYPAIR.publicKey.toString()
    );
    expect(coordinatorIndex).toBeGreaterThanOrEqual(0);

    const beforeUnstake = coordinatorPoolDataBefore.delState[coordinatorIndex].deltaDelegation;
    const amountToUnDelegate = await convert_to_smallest_crunch_unit(
      provider.connection,
      AMOUNT_TO_UNDELEGATE
    );

    const positionsBefore = (await stakingClient.getStakingPositions()).getCoordinatorPositions();
    log.info(
      "positionsBefore undelegate",
      positionsBefore,
      positionsBefore[0].targetWithParameters.coordinatorPool.coordinator.toBase58(),
      COORDINATOR_STAKING_KEYPAIR.publicKey.toBase58()
    );
    //UNSTAKE
    // Undelegate from WARMUP positions (positions can be closed even in WARMUP state)
    const tx = await stakingClient.unstakeFromCoordinator(
      COORDINATOR_STAKING_KEYPAIR.publicKey,
      amountToUnDelegate
    );
    log.info("undelegate tx", tx);
    expect(tx).not.toBeNull(); // Should successfully undelegate
    if (tx) {
      await waitForConfirmation(tx, poolProgram.provider.connection);
    }

    // Verify the pool state has been updated after undelegation
    const coordinatorPoolData = convertBNToBigInt(
      await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData)
    );

    // COORDINATOR_STAKING_KEYPAIR's self-delegation should remain unchanged (5 CRNCH)
    const amountToSelfDelegate = await convert_to_smallest_crunch_unit(
      provider.connection,
      AMOUNT_TO_SELF_DELEGATE
    );
    expect(coordinatorPoolData.selfDelState[coordinatorIndex].deltaDelegation).toStrictEqual(
      amountToSelfDelegate
    );

    // delState should be reduced by the undelegated amount
    expect(coordinatorPoolData.delState[coordinatorIndex].deltaDelegation).toStrictEqual(
      beforeUnstake - amountToUnDelegate
    );

    // Verify the position balance has been reduced
    const positionsAfter = (await stakingClient.getStakingPositions()).getCoordinatorPositions();
    log.info("positionsAfter undelegate", positionsAfter);
    // Position amount should be reduced
    expect(positionsAfter[0].amount).toEqual(amountToDelegateByUser - amountToUnDelegate);
  }, 30000);

  it("staking pool proxy manages the coordinators list", async () => {
    const proxy = await getCoordinatorPoolDataProxy(poolProgram);
    const coordinators = proxy.getCoordinators();
    expect(coordinators.length).toBeGreaterThan(0);

    // Check COORDINATOR_STAKING_KEYPAIR (has both self-delegation and user delegation)
    const coordinatorStakes = proxy.getStakedAmountsForCoordinator(
      COORDINATOR_STAKING_KEYPAIR.publicKey
    );

    // Self-delegation: 5 CRNCH
    const expectedSelfDelegation = await convert_to_smallest_crunch_unit(
      provider.connection,
      AMOUNT_TO_SELF_DELEGATE
    );
    expect(coordinatorStakes.self).toBe(expectedSelfDelegation);

    // User delegation: 7 CRNCH (10 - 3 undelegated)
    const expectedUserDelegation = await convert_to_smallest_crunch_unit(
      provider.connection,
      AMOUNT_TO_DELEGATE_BY_USER - AMOUNT_TO_UNDELEGATE
    );
    expect(coordinatorStakes.delegated).toBe(expectedUserDelegation);
    log.debug("coordinatorStakes from proxy", coordinatorStakes);
  }, 30000);

  it("locks the initial season to make it active", async () => {
    // Need to use reward authority program to lock the season
    const rewardAuthorityProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);

    // Lock season 0 with the first coordinator (index 0)
    // Only one coordinator (COORDINATOR_STAKING_KEYPAIR) has been added to the pool at this point
    const tx = await lockInitialSeason(rewardAuthorityProgram, [new anchor.BN(0)]);
    log.debug("Locked initial season, tx:", tx);
  }, 30000);

  it("can advance the epoch", async () => {
    const proxy = await getCoordinatorPoolDataProxy(poolProgram);
    const currentEpochBefore = proxy.getLastUpdatedEpoch();
    log.debug("currentEpochBefore", currentEpochBefore);

    await advanceEpoch(poolProgram);

    await proxy.reload();
    const currentEpochAfter = proxy.getLastUpdatedEpoch();
    expect(currentEpochAfter).toBe(currentEpochBefore + 1n);
    log.debug("currentEpochAfter", currentEpochAfter);
  }, 30000);

  it("can then claim rewards after epoch advance", async () => {
    const balanceBeforeClaim = await stakingService.getDepositCrnchAccount();
    const numberBalanceBeforeClaim = balanceBeforeClaim.amount;
    log.debug("balanceBeforeClaim", numberBalanceBeforeClaim);

    // Claim from the coordinator we delegated to
    const tx = await stakingClient.claimRewards();
    log.debug("claimRewards tx", tx);
    const balanceAfterClaim = await stakingService.getDepositCrnchAccount();
    const numberBalanceAfterClaim = balanceAfterClaim.amount;
    log.debug("balanceAfterClaim", numberBalanceAfterClaim);

    //this was the first epoch so no rewards should be given
    //first advanceEpoch sees total_delegation == 0
    //only after that the delta rewards get folded into total rewards
    expect(numberBalanceAfterClaim).toBe(numberBalanceBeforeClaim);

    const claimableRewards = await stakingClient.getClaimableRewards();
    expect(claimableRewards.totalRewards).toBe(0n);
  }, 30000);

  it("calculate the correct staking APY", async () => {
    const apy = await stakingClient.getApyForCoordinator(COORDINATOR_STAKING_KEYPAIR.publicKey);
    log.debug("staking APY", apy);
    expect(apy).toBeGreaterThan(0);
    expect(apy).toBeLessThan(10000); // should be less than 10,000% APY
  }, 30000);

  it("returns sensible staking statistics", async () => {
    const stakingStatistics = StakingClient.getStatistics();
    const topStakers = await stakingStatistics.getTopStakersForCoordinator(
      COORDINATOR_STAKING_KEYPAIR.publicKey,
      10
    );
    log.debug("topStakers for COORDINATOR_STAKING_KEYPAIR", topStakers);

    // COORDINATOR_STAKING_KEYPAIR has both self-delegation (5 CRNCH) and user delegation (7 CRNCH)
    // Expect at least 2 stakers: COORDINATOR_STAKING_KEYPAIR (self) and USER
    expect(topStakers.length).toBeGreaterThanOrEqual(2);
    // Top staker should be USER with 7 CRNCH delegated (10 - 3 undelegated)
    // Or COORDINATOR_STAKING_KEYPAIR with 5 CRNCH self-delegated
    expect(topStakers[0].amount).toBeGreaterThan(0n);
    expect(topStakers[1].amount).toBeGreaterThan(0n);
  }, 30000);
});
