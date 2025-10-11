import * as anchor from "@coral-xyz/anchor";
import { Wallet } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { loadKeypair } from "@crunchdao/shared-cli";
import { COORDINATOR_POOL_CONFIG, createStakingConfig, getCoordinatorPoolConfig, requestAirdrop, StakingConfig, StakingService, StakingServiceWithContext } from "@crunchdao/sdk";
import {
  getNetworkConstants,
  log,
  waitForConfirmation,
} from "@crunchdao/sdk";
import {
  initializeCoordinatorPool,
  setupCoordinatorStakingPoolAccount,
  addCoordinatorToPoolData,
  markStakingAccountAsCoordinator
} from "@crunchdao/sdk";
import { CoordinatorPool, CoordinatorPoolIDL, Staking, StakingIDL } from "@crunchdao/programs";
import { setupCoordinatorPoolProgram } from "./spec.utils";
import { Program, AnchorProvider } from "@coral-xyz/anchor";
import { assert } from "console";

const COORDINATOR_KEYPAIR = loadKeypair("./accounts/staking_coordinator.json");
const USER_KEYPAIR = loadKeypair("./accounts/user.json");

log.setLevel("info");

const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
const { CRNCH_TOKEN } = getNetworkConstants("localnet");
const CRUNCH_GOVERNANCE_REALM = new PublicKey("8ZsD6w5r7mHkR3w2d8bF7yV4v1vU6d8Z1z5X9yV3J7oK");
const COORDINATOR_POOL_PROGRAM_ID = new PublicKey(CoordinatorPoolIDL.address);
const [COORDINATOR_POOL_CONFIG_PDA] = PublicKey.findProgramAddressSync(
  [Buffer.from(COORDINATOR_POOL_CONFIG)],
  COORDINATOR_POOL_PROGRAM_ID
);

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
    log.debug("createStakingConfig tx", tx);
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
    anchor.setProvider(customProvider);
    stakingProgram = anchor.workspace.Staking as Program<Staking>;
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
    assert(coordinatorPoolConfig.length === 1);

    const coordinatorPoolData = await poolProgram.account.coordinatorPoolData.all();
    log.debug("coordinatorPoolData", coordinatorPoolData);
    assert(coordinatorPoolData.length === 1);
    const poolData = coordinatorPoolData[0].account;
    assert(Number(poolData.lastUpdatedEpoch) > 0);
  }, 30000);

  it("creates a staking account for the coordinator", async () => {
    const stakingAccountBefore = await stakingProgram.account.stakingAccount.all();
    assert(stakingAccountBefore.length === 0);

    const tx = await stakingService.depositAmount(10);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    const stakingAccount = await stakingProgram.account.stakingAccount.all();
    assert(stakingAccount.length === 1);

    log.debug("stakingAccount", stakingAccount);
  }, 30000);

  it("adds the coordinator to the pool coordinator list", async () => { 
    
    const tx = await addCoordinatorToPoolData(poolProgram, COORDINATOR_KEYPAIR.publicKey);
    const coordinatorPoolData = await poolProgram.account.coordinatorPoolData.all();
    const poolData = coordinatorPoolData[0].account;
    assert(poolData.coordinators.length === 1);
    assert(poolData.coordinators[0].toBase58() === COORDINATOR_KEYPAIR.publicKey.toBase58());
    log.debug("poolData", poolData, tx);
  }, 30000);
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
    assert(stakingAccount.length === 1);

    const tx = await markStakingAccountAsCoordinator(
      stakingProgram,
      stakingAccount[0].publicKey
    );
    log.debug("markStakingAccountAsCoordinator tx", tx);

    const stakingAccountsAfter = await stakingProgram.account.stakingAccount.all();
    assert(stakingAccountsAfter.length === 1);

    const stakingAccountAfter = stakingAccountsAfter[0].account;
    assert(stakingAccountAfter.coordinatorKey.toBase58() === stakingAccountAfter.userKey.toBase58());
  }, 30000);

});

describe("test the poolprogram with coordinator wallet", () => {
  let poolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  
  beforeAll(async () => {
    const provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(COORDINATOR_KEYPAIR);
    const customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);
    anchor.setProvider(customProvider);
  
    stakingProgram = anchor.workspace.Staking as Program<Staking>;
  
    poolProgram = await setupCoordinatorPoolProgram(COORDINATOR_KEYPAIR);
  });

  it("can setup the coordinator pool in the CoordinatorPoolData account", async () => {
    // This test is covered in the previous describe block

    // First we need to create the staking config
    log.debug("Coordinator Pool Program accounts before", poolProgram);
    const stakingAccount = await stakingProgram.account.stakingAccount.all();
    assert(stakingAccount.length === 1);

    const tx = await setupCoordinatorStakingPoolAccount(poolProgram, COORDINATOR_KEYPAIR, stakingAccount[0].publicKey);
    log.debug("setupCoordinatorStakingPoolAccount tx", tx);
  }, 30000);


  it("self delegates when calling delegate", async () => {
    const poolConfig = await getCoordinatorPoolConfig(poolProgram);

    const stakingPositionsAccounts = await stakingProgram.account.stakingPositions.all();
    expect(stakingPositionsAccounts.length).toBe(1);

    let coordinatorPoolData = await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData);

    const amountToDelegate = 10000; // 10 CRNCH with 3 decimals
    await poolProgram.methods
      .delegate(new anchor.BN(amountToDelegate))
      .accounts({
        coordinator: COORDINATOR_KEYPAIR.publicKey
      })
      .rpc();
    
    // check if it was delegated, it should be in selfDelState, as I am delegating to myself
    coordinatorPoolData = await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData);
    
    //console.log("coordinator[0]:", coordinatorPoolData.coordinators[0].toString());
    expect(coordinatorPoolData.delState[0].deltaDelegation).toStrictEqual(new anchor.BN(0));
    expect(coordinatorPoolData.selfDelState[0].deltaDelegation).toStrictEqual(new anchor.BN(10000));

    const stakingPositionsAccountsAfter = await stakingProgram.account.stakingPositions.all();
    expect(stakingPositionsAccountsAfter.length).toBe(1);
    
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
    expect(stakingAccountBefore.length).toBe(1); // coordinator's account exists

    console.log("depositing amount with wallet", customProvider.wallet.publicKey.toBase58());
    const tx = await stakingService.depositAmount(10);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    const stakingAccount = await stakingProgram.account.stakingAccount.all();
    expect(stakingAccount.length).toBe(2); // new user account exists
    log.debug("stakingAccount", stakingAccount);

    
  }
  , 30000);

  it("should delegate to the coordinator", async () => {
    const poolConfig = await getCoordinatorPoolConfig(poolProgram);

    const stakingPositionsAccounts = await stakingProgram.account.stakingPositions.all();
    expect(stakingPositionsAccounts.length).toBe(2);

    console.log("poolprogram with wallet", poolProgram.provider.wallet.publicKey.toBase58());
    const amountToDelegate = 5000; 
    const tx = await poolProgram.methods
      .delegate(new anchor.BN(amountToDelegate))
      .accounts({
        coordinator: COORDINATOR_KEYPAIR.publicKey
      })
      .rpc();
    
    console.log("delegate tx", tx);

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
      console.log("undelegate tx", tx);

      const coordinatorPoolData = await poolProgram.account.coordinatorPoolData.fetch(poolConfig.coordinatorPoolData);

      //it is not self delegation so should stay 10000
      expect(Number(coordinatorPoolData.selfDelState[0].deltaDelegation)).toStrictEqual(Number(10000));
      expect(Number(coordinatorPoolData.delState[0].deltaDelegation)).toStrictEqual(Number(2500));
  });
});