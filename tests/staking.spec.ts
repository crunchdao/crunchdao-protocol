import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, IdlAccounts, Program, Wallet } from "@coral-xyz/anchor";
import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import {
  log,
  StakingServiceWithContext,
  StakingService,
  COORDINATOR_POOL_CONFIG,
  createStakingConfig,
  updateStakingConfig,
  getStakingConfig,
  createStreamflowMetadata,
  requestAirdrop,
  waitForConfirmation,
  getNetworkConstants,
  createStakingGovernancePool,
  initializeCoordinatorPool,
  addCoordinatorToPoolData,
  markStakingAccountAsCoordinator,
  setupCoordinatorStakingPoolAccount,
  getCoordinatorPoolConfig
} from "@crunchdao/sdk";

log.setLevel("debug");
import { CoordinatorPool, CoordinatorPoolIDL, Staking, StakingIDL } from "@crunchdao/programs";
import { loadKeypair } from "@crunchdao/shared-cli";
type StakingConfig = IdlAccounts<Staking>["stakingConfig"];
import { getMint, getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";

import { setupCoordinatorPoolProgram } from "./spec.utils";

const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
const USER_KEYPAIR = loadKeypair("./accounts/user.json");
const COORDINATOR_KEYPAIR = loadKeypair("./accounts/staking_coordinator.json");
const { CRNCH_TOKEN } = getNetworkConstants("localnet");
const INITIAL_DEPOSIT_AMOUNT = 5_000;

const CRUNCH_GOVERNANCE_REALM = new PublicKey("8ZsD6w5r7mHkR3w2d8bF7yV4v1vU6d8Z1z5X9yV3J7oK");
const STREAMFLOW_CONTRACT_ADDRESS = new PublicKey("8JMehcrSMbC7HSXVbVUX6siBTFhwMZHp2MtMCdHcoNbJ");

const COORDINATOR_POOL_PROGRAM_ID = new PublicKey(CoordinatorPoolIDL.address);
const [COORDINATOR_POOL_CONFIG_PDA] = PublicKey.findProgramAddressSync(
  [Buffer.from(COORDINATOR_POOL_CONFIG)],
  COORDINATOR_POOL_PROGRAM_ID
);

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
      poolAuthority: COORDINATOR_POOL_CONFIG_PDA,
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

  xit("creates a staking governance pool", async () => {
    const tx = await createStakingGovernancePool(stakingProgram);
    log.info("created staking governance pool", tx);

    const stakingPools = await stakingProgram.account.stakingPoolGovernance.all();
    expect(stakingPools.length).toBe(1);
    expect(stakingPools[0].account.totalStaked.toNumber()).toBe(0);
    expect(stakingPools[0].account.totalShares.toNumber()).toBe(0);
  });
});

describe("the stakingpool admin should setup the staking pool", () => {
  let poolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let stakingService: StakingService;
  let provider: AnchorProvider;
  let customProvider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(COORDINATOR_KEYPAIR);
    customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);
    stakingProgram = new Program<Staking>(StakingIDL, customProvider);
    stakingService = StakingServiceWithContext({
      program: stakingProgram,
      CRNCH_TOKEN,
    });

    poolProgram = await setupCoordinatorPoolProgram(AUTHORITY_KEYPAIR);
    await requestAirdrop(provider.connection, COORDINATOR_KEYPAIR.publicKey, 1);
  });

  it("Initializes the CoordinatorPool zero copy account and sets the initial epoch in it", async () => {

    const tx = await initializeCoordinatorPool(poolProgram, new PublicKey("7Ru2AVcGzW44nkFc8TzmB4Jx6KNR2TwsJBaetHhDX5mu"), new anchor.BN(10000));

    await waitForConfirmation(tx, poolProgram.provider.connection);

    const coordinatorPoolConfig = await poolProgram.account.coordinatorPoolConfig.all();
    log.debug("coordinatorPoolConfig", coordinatorPoolConfig);
    expect(coordinatorPoolConfig.length).toBe(1);

    const coordinatorPoolData = await poolProgram.account.coordinatorPoolData.all();
    log.debug("coordinatorPoolData", coordinatorPoolData);
    expect(coordinatorPoolData.length).toBe(1);
    const poolData = coordinatorPoolData[0].account;
    expect(Number(poolData.lastUpdatedEpoch)).toBeGreaterThan(0);
  }, 30000);

  it("creates a staking account for the coordinator", async () => {
    const stakingAccountBefore = await stakingProgram.account.stakingAccount.all();
    expect(stakingAccountBefore.length).toBe(0);

    const tx = await stakingService.depositAmount(10);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    const stakingAccount = await stakingProgram.account.stakingAccount.all();
    expect(stakingAccount.length).toBe(1);
  }, 30000);

  it("adds the coordinator to the pool coordinator list", async () => {

    const tx = await addCoordinatorToPoolData(poolProgram, COORDINATOR_KEYPAIR.publicKey);
    const coordinatorPoolData = await poolProgram.account.coordinatorPoolData.all();
    const poolData = coordinatorPoolData[0].account;
    expect(poolData.coordinators[0].toBase58()).toBe(COORDINATOR_KEYPAIR.publicKey.toBase58());
    log.debug("poolData", poolData, tx);
  }, 30000);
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
    stakingProgram = new Program<Staking>(StakingIDL, customProvider);
    stakingService = StakingServiceWithContext({
      program: stakingProgram,
      CRNCH_TOKEN,
    });

    const tx = await provider.connection.requestAirdrop(USER_KEYPAIR.publicKey, 10 * LAMPORTS_PER_SOL);
    await waitForConfirmation(tx, provider.connection);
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
    const stakingAccount = await stakingProgram.account.stakingAccount.all();
    expect(stakingAccount.length).toBe(2);

    const tx = await markStakingAccountAsCoordinator(
      stakingProgram,
      stakingAccount[0].publicKey
    );
    log.debug("markStakingAccountAsCoordinator tx", tx);

    const stakingAccountsAfter = await stakingProgram.account.stakingAccount.all();
    expect(stakingAccountsAfter.length).toBe(2);

    const stakingAccountAfter = stakingAccountsAfter[0].account;
    expect(stakingAccountAfter.coordinatorKey.toBase58()).toBe(stakingAccountAfter.userKey.toBase58());
  }, 30000);

});


describe("test the poolprogram with coordinator wallet", () => {
  let poolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  
  beforeAll(async () => {
    const provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(COORDINATOR_KEYPAIR);
    const customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);
  
    stakingProgram = new Program<Staking>(StakingIDL, customProvider);
    poolProgram = await setupCoordinatorPoolProgram(COORDINATOR_KEYPAIR);
  });

  it("can setup the coordinator pool in the CoordinatorPoolData account", async () => {
    // This test is covered in the previous describe block

    // First we need to create the staking config
    log.debug("Coordinator Pool Program accounts before", poolProgram);
    const stakingAccount = await stakingProgram.account.stakingAccount.all();
    expect(stakingAccount.length).toBe(2);

    const tx = await setupCoordinatorStakingPoolAccount(poolProgram, COORDINATOR_KEYPAIR, stakingAccount[0].publicKey);
    log.debug("setupCoordinatorStakingPoolAccount tx", tx);
  }, 30000);


  it("self delegates when calling delegate", async () => {
    const poolConfig = await getCoordinatorPoolConfig(poolProgram);

    const stakingPositionsAccounts = await stakingProgram.account.stakingPositions.all();
    expect(stakingPositionsAccounts.length).toBe(2); // one for the user, one for the coordinator

    let coordinatorPoolData = await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData);

    const amountToDelegate = 10_000; // 10 CRNCH with 3 decimals
    await poolProgram.methods
      .delegate(new anchor.BN(amountToDelegate))
      .accounts({
        coordinator: COORDINATOR_KEYPAIR.publicKey
      })
      .rpc();
    
    // check if it was delegated, it should be in selfDelState, as I am delegating to myself
    coordinatorPoolData = await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData);
    
    expect(coordinatorPoolData.delState[0].deltaDelegation).toStrictEqual(new anchor.BN(0));
    expect(coordinatorPoolData.selfDelState[0].deltaDelegation).toStrictEqual(new anchor.BN(10000));

    const stakingPositionsAccountsAfter = await stakingProgram.account.stakingPositions.all();
    expect(stakingPositionsAccountsAfter.length).toBe(2);
    
    const finalPositions = stakingPositionsAccountsAfter[0].account;
    expect(finalPositions.totalCrnchStaked.toNumber()).toBe(amountToDelegate);

  }, 30000);
});

describe("test the poolprogram with user wallet", () => {
  let poolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let stakingService: StakingService;
  let provider: AnchorProvider;
  let customProvider: AnchorProvider;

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
    await requestAirdrop(provider.connection, USER_KEYPAIR.publicKey, 10);
  });

  it("needs to deposit to create a staking account", async () => {
    const stakingAccountBefore = await stakingProgram.account.stakingAccount.all();
    expect(stakingAccountBefore.length).toBe(2); // coordinator's account exists

    log.debug("depositing amount with wallet", customProvider.wallet.publicKey.toBase58());
    const tx = await stakingService.depositAmount(10);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    const stakingAccount = await stakingProgram.account.stakingAccount.all();
    expect(stakingAccount.length).toBe(2); // new user account exists
  }
  , 30000);

  it("should delegate to the coordinator", async () => {
    const poolConfig = await getCoordinatorPoolConfig(poolProgram);

    const stakingPositionsAccounts = await stakingProgram.account.stakingPositions.all();
    expect(stakingPositionsAccounts.length).toBe(2);

    log.debug("poolprogram with wallet", poolProgram.provider.wallet.publicKey.toBase58());
    const amountToDelegate = 5000; 
    const tx = await poolProgram.methods
      .delegate(new anchor.BN(amountToDelegate))
      .accounts({
        coordinator: COORDINATOR_KEYPAIR.publicKey
      })
      .rpc();
    
    log.debug("delegate tx", tx);

    const coordinatorPoolData = await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData);

    //it is not self delegation so should stay 10000
    expect(Number(coordinatorPoolData.selfDelState[0].deltaDelegation)).toStrictEqual(Number(10000));

    // check if it was delegated, it should be in selfDelState, as I am delegating to someone else
    expect(coordinatorPoolData.delState[0].deltaDelegation).toStrictEqual(new anchor.BN(amountToDelegate));

    const stakingPositionsAccountsAfter = await stakingProgram.account.stakingPositions.all();
    expect(stakingPositionsAccountsAfter.length).toBe(2);
    
    const finalPositions = stakingPositionsAccountsAfter[1].account;
    expect(finalPositions.positions[0].crnchStaked.toString()).toBe(Number(amountToDelegate).toString());
    expect(finalPositions.totalCrnchStaked.toString()).toBe(new anchor.BN(amountToDelegate).toString());
  }, 30000);

  it("should undelegate from the coordinator", async () => {
    const poolConfig = await getCoordinatorPoolConfig(poolProgram);
    const amountToUnDelegate = 2500; 
    const tx = await poolProgram.methods
      .undelegate(0, new anchor.BN(amountToUnDelegate))
      .accounts({
        coordinator: COORDINATOR_KEYPAIR.publicKey
      })
      .rpc();
      log.debug("undelegate tx", tx);

      const coordinatorPoolData = await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData);

      //it is not self delegation so should stay 10000
      expect(Number(coordinatorPoolData.selfDelState[0].deltaDelegation)).toStrictEqual(Number(10000));
      // 5000 - 2500 = 2500
      expect(Number(coordinatorPoolData.delState[0].deltaDelegation)).toStrictEqual(Number(2500));
  });
});


describe("the staking authority manages the epoch", () => {
  let poolProgram: Program<CoordinatorPool>;
  let provider: AnchorProvider;
  let customProvider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(AUTHORITY_KEYPAIR);
    customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);
    anchor.setProvider(customProvider);
    poolProgram = new Program(CoordinatorPoolIDL, customProvider);
  });

  it("creates a token account for the coordinator_pool_reward_custody", async () => {
    const connection = provider.connection;

    // Create the associated token account for the coordinator pool config
    // This is where rewards will be deposited for distribution
    const coordinatorPoolRewardCustody = await getOrCreateAssociatedTokenAccount(
      connection,
      AUTHORITY_KEYPAIR,
      CRNCH_TOKEN,
      COORDINATOR_POOL_CONFIG_PDA,
      true // allowOwnerOffCurve - pool config PDA can be off the ed25519 curve
    );

    log.debug("Created coordinator_pool_reward_custody", coordinatorPoolRewardCustody.address.toBase58());

    // Mint CRUNCH tokens to the pool's custody account
    const amountToMint = await convert_to_smallest_crunch_unit(connection, 1000); // Mint 1000 CRUNCH

    const mintSig = await mintTo(
      connection,
      AUTHORITY_KEYPAIR,
      CRNCH_TOKEN,
      coordinatorPoolRewardCustody.address,
      AUTHORITY_KEYPAIR,
      amountToMint
    );

    log.debug("Minted CRUNCH to custody account, signature:", mintSig);

    expect(coordinatorPoolRewardCustody.address.toBase58()).toBeDefined();
  }, 30000);
  

  it("advances the epoch", async () => {
    const poolConfig = await getCoordinatorPoolConfig(poolProgram);
    log.debug("poolConfig pooldata", poolConfig.coordinatorPoolData.toBase58());
    const coordinatorPoolData = await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData);

    const del_state = coordinatorPoolData.delState[0];
    const self_del_state = coordinatorPoolData.selfDelState[0];
    expect(Number(del_state.deltaDelegation)).toBeGreaterThan(0);
    expect(Number(self_del_state.deltaDelegation)).toBeGreaterThan(0);

    const starting_epoch = Number(coordinatorPoolData.lastUpdatedEpoch);
    log.debug("Starting epoch", starting_epoch);
    const tx = await poolProgram.methods.advanceEpoch().rpc();
    log.debug("markStakingAccountAsCoordinator tx", tx);
    const coordinatorPoolDataAfter = await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData);
    const ending_epoch = Number(coordinatorPoolDataAfter.lastUpdatedEpoch);
    log.debug("Ending epoch", ending_epoch);
    expect(Number(ending_epoch)).toBeGreaterThan(starting_epoch);

    //check if del_states are reset to 0
    const del_state_after = coordinatorPoolDataAfter.delState[0];
    const self_del_state_after = coordinatorPoolDataAfter.selfDelState[0];
    //total delegation after first advance should reflect the stake/unstakes
    expect(Number(del_state_after.totalDelegation)).toBe(2500);
    expect(Number(self_del_state_after.totalDelegation)).toBe(10000);

    expect(Number(del_state_after.deltaDelegation)).toBe(0);
    expect(Number(self_del_state_after.deltaDelegation)).toBe(0);

    const rewards = coordinatorPoolDataAfter.numEvents;
    log.debug("Rewards distributed in epoch", Number(rewards));
    expect (Number(rewards)).toBe(ending_epoch - starting_epoch);

    expect(coordinatorPoolDataAfter.events.length).toBe(52);
    const events = coordinatorPoolDataAfter.events[0];
    expect(Number(events.epoch)).toBe(starting_epoch);
    log.debug("Events in epoch", events);
  }, 30000);

});