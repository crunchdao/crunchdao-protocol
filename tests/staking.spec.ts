import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, IdlAccounts, Program, Wallet } from "@coral-xyz/anchor";
import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import {
  log,
  StakingServiceWithContext,
  StakingService,
  createStakingConfig,
  updateStakingConfig,
  getStakingConfig,
  createStakingPool,
  createStreamflowMetadata,
  requestAirdrop,
  waitForConfirmation,
  getNetworkConstants,
  createStakingGovernancePool,
  getConstantValue,
} from "@crunchdao/sdk";
log.setLevel("debug");
import { Staking } from "@crunchdao/programs";
import { loadKeypair } from "@crunchdao/shared-cli";
type StakingConfig = IdlAccounts<Staking>["stakingConfig"];
import { StakingIDL } from "@crunchdao/programs";
import { getAccount, getAssociatedTokenAddressSync, getMint } from "@solana/spl-token";

const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
const USER_KEYPAIR = loadKeypair("./accounts/user.json");
const COORDINATOR_KEYPAIR = loadKeypair("./accounts/staking_coordinator.json");
const { CRNCH_TOKEN } = getNetworkConstants("localnet");
const INITIAL_DEPOSIT_AMOUNT = 5_000;

const CRUNCH_GOVERNANCE_REALM = new PublicKey("8ZsD6w5r7mHkR3w2d8bF7yV4v1vU6d8Z1z5X9yV3J7oK");
const STREAMFLOW_CONTRACT_ADDRESS = new PublicKey("8JMehcrSMbC7HSXVbVUX6siBTFhwMZHp2MtMCdHcoNbJ");

const convert_to_smallest_crunch_unit = async (connection: Connection, amount: number) => {
  const mint = await getMint(connection, CRNCH_TOKEN);
  return Math.floor(amount * Math.pow(10, mint.decimals));
};

const assertVoterWeightToBe = async (stakingProgram: Program<Staking>, value: number) => {
  const voterWeightRecords = await stakingProgram.account.voterWeightRecord.all();
  const voterWeightRecord = voterWeightRecords[0].account;
  expect(Number(voterWeightRecord.voterWeight)).toBe(value);
};

describe("Staking admin", () => {
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    stakingProgram = new Program<Staking>(StakingIDL, provider);
  });

  it("creates a staking config", async () => {
    const config: StakingConfig = {
      bump: 255,
      crnchMint: CRNCH_TOKEN,
      stakingAdminAuthority: AUTHORITY_KEYPAIR.publicKey,
      crnchGovernanceRealm: CRUNCH_GOVERNANCE_REALM,
    };

    const tx = await createStakingConfig(stakingProgram, AUTHORITY_KEYPAIR, config);
    log.info("created staking config", tx);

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

  it("creates a staking governance pool", async () => {
    const tx = await createStakingGovernancePool(stakingProgram);
    log.info("created staking governance pool", tx);

    const stakingPools = await stakingProgram.account.stakingPoolGovernance.all();
    expect(stakingPools.length).toBe(1);
    expect(stakingPools[0].account.totalStaked.toNumber()).toBe(0);
    expect(stakingPools[0].account.totalShares.toNumber()).toBe(0);
  });
});

describe("Staking User", () => {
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

    await provider.connection.requestAirdrop(USER_KEYPAIR.publicKey, 10 * LAMPORTS_PER_SOL);

    await requestAirdrop(provider.connection, COORDINATOR_KEYPAIR.publicKey, 1);
  });

  it("Creates a user deposit account and after deposit, the user deposit account has the correct amount", async () => {
    const userCrnchATABeforeDeposit = await stakingService.getUserCrnchATA();
    const walletBalanceBeforeDeposit = await Number(userCrnchATABeforeDeposit.amount);

    const depositAmountInSmallestUnit = await convert_to_smallest_crunch_unit(
      provider.connection,
      INITIAL_DEPOSIT_AMOUNT
    );

    const tx = await stakingService.depositAmount(depositAmountInSmallestUnit);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    const userCrnchDepositAccountAfterDeposit = await stakingService.getDepositCrnchAccount();
    expect(Number(userCrnchDepositAccountAfterDeposit.amount)).toBe(depositAmountInSmallestUnit);

    const userCrnchATAAfterDeposit = (await stakingService.getUserCrnchATA()).amount;
    expect(Number(userCrnchATAAfterDeposit)).toBe(
      walletBalanceBeforeDeposit - depositAmountInSmallestUnit
    );
  });

  it("Creates withdraws and amount, the user deposit account has the correct amount", async () => {
    const withdrawAmountInSmallestUnit = await convert_to_smallest_crunch_unit(
      provider.connection,
      INITIAL_DEPOSIT_AMOUNT
    );
    const tx = await stakingService.withdrawAmount(withdrawAmountInSmallestUnit);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    const userCrunchDepositAccountAfterWithdraw = await stakingService.getDepositCrnchAccount();

    expect(Number(userCrunchDepositAccountAfterWithdraw.amount)).toBe(0);
  });

  it("Create stake pool", async () => {
    const stakingAccount = await stakingService.getUserStakingAccount();

    const tx2 = await createStakingPool(
      stakingProgram,
      COORDINATOR_KEYPAIR.publicKey,
      stakingAccount,
      AUTHORITY_KEYPAIR,
      CRNCH_TOKEN
    );
    await waitForConfirmation(tx2, stakingProgram.provider.connection);
    log.info("created staking pool", tx2);
    let stakingPool = await stakingService.getCoordinatorStakingPool(COORDINATOR_KEYPAIR.publicKey);
    log.info("found staking pool", stakingPool);

    expect(stakingPool.coordinator.toBase58()).toBe(COORDINATOR_KEYPAIR.publicKey.toBase58());
    expect(stakingPool.coordinatorStakingAccount.toBase58()).toBe(stakingAccount.toBase58());
    expect(stakingPool.totalStaked.toNumber()).toBe(0);
    expect(stakingPool.totalSelfStaked.toNumber()).toBe(0);
    expect(stakingPool.totalShares.toNumber()).toBe(0);
    expect(stakingPool.totalSelfShares.toNumber()).toBe(0);
    expect(stakingPool.positions.length).toBe(0);
    expect(stakingPool.payoutEvents.length).toBe(0);

    /////////////
    // Stake on yourself
    //////////////
    const depositAmountInSmallestUnit = await convert_to_smallest_crunch_unit(
      provider.connection,
      INITIAL_DEPOSIT_AMOUNT
    );
    log.info("staking on mysql", depositAmountInSmallestUnit);

    const tx = await stakingService.depositAmount(depositAmountInSmallestUnit);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    log.info("amount deposited", tx);
    const stakeCrnchAmount = await convert_to_smallest_crunch_unit(provider.connection, 500);

    let tx3 = await stakingService.addStakeToPool(COORDINATOR_KEYPAIR.publicKey, stakeCrnchAmount);
    log.info("addStakeToPool tx = ", tx3);
    await waitForConfirmation(tx3, stakingProgram.provider.connection);

    // check pool state
    log.info("check pool state after adding stake", tx3);
    stakingPool = await stakingService.getCoordinatorStakingPool(COORDINATOR_KEYPAIR.publicKey);
    const stakingPoolAddress = stakingService.getStakingPoolAddress(COORDINATOR_KEYPAIR.publicKey);

    const [stakingPoolAuthorityPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from(getConstantValue(stakingProgram, "stakingPoolAuthoritySeed")), stakingPoolAddress.toBuffer()],
      stakingProgram.programId
    );

    log.info("stakingPoolAuthorityPDA", stakingPoolAuthorityPDA.toBase58());

    const poolTokenAccountAddress = await getAssociatedTokenAddressSync(CRNCH_TOKEN,
          stakingPoolAuthorityPDA, true
    );

    log.info("poolTokenAccountAddress", poolTokenAccountAddress.toBase58());

    try {
      const poolTokenAccount = await getAccount((stakingProgram.provider as AnchorProvider).connection, poolTokenAccountAddress);
      expect(Number(poolTokenAccount.amount)).toBe(0);
    } catch (error) {
      log.error("Error fetching pool token account", error);
      throw error;
    }
      
    const EXPECTED_SHARES = 49999166720;
    expect(stakingPool.totalStaked.toNumber()).toBe(stakeCrnchAmount);
    expect(stakingPool.totalShares.toNumber()).toBe(EXPECTED_SHARES);
    expect(stakingPool.positions.length).toBe(1);
    expect(stakingPool.totalSelfShares.toNumber()).toBe(EXPECTED_SHARES);
    expect(stakingPool.totalSelfStaked.toNumber()).toBe(stakeCrnchAmount);

    // check staking account state
    let stakingPositions = await stakingService.getUserStakingPositions(stakingAccount);
    expect(stakingPositions.totalCrnchStaked.toNumber()).toBe(stakeCrnchAmount);
    expect(stakingPositions.positions.length).toBe(1);
    expect(stakingPositions.positions[0].crnchStaked.toNumber()).toBe(stakeCrnchAmount);
    expect(stakingPositions.positions[0].sharesAcquired.toNumber()).toBe(EXPECTED_SHARES);

    //check staking pool ata balance

    await stakingService.removeStakeFromPool(
      COORDINATOR_KEYPAIR.publicKey,
      stakingPositions.positions[0].sharesAcquired.toNumber()
    );

    // check pool state
    stakingPool = await stakingService.getCoordinatorStakingPool(COORDINATOR_KEYPAIR.publicKey);
    //expect(stakingPool.totalStaked.toNumber()).toBe(0);
    expect(stakingPool.totalShares.toNumber()).toBe(0);
    expect(stakingPool.positions.length).toBe(0);
    expect(stakingPool.totalSelfShares.toNumber()).toBe(0);
    //expect(stakingPool.totalSelfStaked.toNumber()).toBe(0);

    // check staking account state
    stakingPositions = await stakingService.getUserStakingPositions(stakingAccount);
    expect(stakingPositions.totalCrnchStaked.toNumber()).toBe(0);
    expect(stakingPositions.positions.length).toBe(0);
  });

  it("should create a new Voter weight record", async () => {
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

  it("should update the weight of the Voter weight record after governance stake", async () => {
    await assertVoterWeightToBe(stakingProgram, 0);
    await stakingService.addStakeToGovernancePool(1);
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

  it("should be able to update the weight of the Voter weight record with the contract value", async () => {
    await assertVoterWeightToBe(stakingProgram, 1);
    await stakingService.updateVoterWeight(
      { castVote: {} },
      new PublicKey(STREAMFLOW_CONTRACT_ADDRESS)
    );
    await assertVoterWeightToBe(stakingProgram, 20833335);
  });
});
