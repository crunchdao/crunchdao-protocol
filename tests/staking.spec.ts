//implement staking tests
import * as anchor from "@coral-xyz/anchor";
import {
  AnchorProvider,
  IdlAccounts,
  Program,
  Wallet,
} from "@coral-xyz/anchor";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";

import { waitForConfirmation } from "../lib/utils/utils";
import log from "../lib/utils/logging";

import {
  CRNCH_TOKEN,
  AUTHORITY_KEYPAIR,
  USER_KEYPAIR,
  COORDINATOR_KEYPAIR,
} from "../app/constants_localnet";

import {
  StakingServiceWithContext,
  StakingService,
  createStakingConfig,
  updateStakingConfig,
  getStakingConfig,
  createStakingPool,
} from "../lib/services/staking.service";

import { CrunchServiceWithContext } from "../lib/services/crunch.service";

import { requestAirdrop } from "../app/utils/utils";

import { Staking } from "../target/types/staking";
type StakingConfig = IdlAccounts<Staking>["stakingConfig"];
// eslint-disable-next-line @typescript-eslint/no-require-imports
const IDL = require("../target/idl/staking.json");

const INITIAL_DEPOSIT_AMOUNT = 5000;

describe("Staking admin", () => {
  let stakingProgram: Program<Staking>;
  let stakingService: StakingService;
  let provider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    stakingProgram = new Program<Staking>(IDL, provider);
  });

  it("creates a staking config", async () => {
    const config: StakingConfig = {
      bump: 255,
      crnchMint: CRNCH_TOKEN,
      stakingAdminAuthority: AUTHORITY_KEYPAIR.publicKey,
    };

    const tx = await createStakingConfig(
      stakingProgram,
      AUTHORITY_KEYPAIR,
      config
    );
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
    } catch (error) {}

    ////////////////////////////////////////////////////////////
    // admin authority should be able to change the config
    ////////////////////////////////////////////////////////////
    const newMint = new PublicKey(
      "H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc"
    );
    const config2: StakingConfig = {
      bump: 255,
      crnchMint: newMint,
      stakingAdminAuthority: PublicKey.default,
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
    } catch (error) {}

    // set it back to the original, otherwise there will be side effects
    await updateStakingConfig(stakingProgram, AUTHORITY_KEYPAIR, config);
    const configOnChain2 = await getStakingConfig(stakingProgram);
    expect(configOnChain2.crnchMint.toBase58()).toBe(CRNCH_TOKEN.toBase58());
    expect(configOnChain2.stakingAdminAuthority.toBase58()).toBe(
      AUTHORITY_KEYPAIR.publicKey.toBase58()
    );
  });
});

describe("Staking User", () => {
  let stakingProgram: Program<Staking>;
  let stakingService: StakingService;
  let provider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(USER_KEYPAIR);
    const customProvider = new AnchorProvider(
      provider.connection,
      wallet,
      provider.opts
    );
    anchor.setProvider(customProvider);
    stakingProgram = anchor.workspace.Staking as Program<Staking>;
    stakingService = StakingServiceWithContext({
      program: stakingProgram,
      CRNCH_TOKEN,
    });

    await provider.connection.requestAirdrop(
      USER_KEYPAIR.publicKey,
      10 * LAMPORTS_PER_SOL
    );

    await requestAirdrop(provider.connection, COORDINATOR_KEYPAIR.publicKey, 1);
  });

  it("Creates a user deposit account and after deposit, the user deposit account has the correct amount", async () => {
    const crunchAccountBeforeDeposit =
      await stakingService.getUserCrunchAccount();
    log.info(
      "crunch account before deposit",
      crunchAccountBeforeDeposit.amount
    );
    const balanceBeforeDeposit = await Number(
      crunchAccountBeforeDeposit.amount
    );

    const tx = await stakingService.stakeAmount(INITIAL_DEPOSIT_AMOUNT);
    log.info("staked amount in transaction", tx);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    const depositAccountAfterDeposit =
      await stakingService.getDepositCrunchAccount();
    log.info(
      "deposit account after deposit",
      depositAccountAfterDeposit.address.toBase58()
    );
    expect(Number(depositAccountAfterDeposit.amount)).toBe(
      INITIAL_DEPOSIT_AMOUNT
    );

    const crunchAccountAfterDeposit = (
      await stakingService.getUserCrunchAccount()
    ).amount;

    expect(Number(crunchAccountAfterDeposit)).toBe(
      balanceBeforeDeposit - INITIAL_DEPOSIT_AMOUNT
    );
  });

  it("Creates withdraws and amount, the user deposit account has the correct amount", async () => {
    const tx = await stakingService.withdrawAmount(INITIAL_DEPOSIT_AMOUNT);
    await waitForConfirmation(tx, stakingProgram.provider.connection);

    const depositAccountAfterWithdraw =
      await stakingService.getDepositCrunchAccount();

    expect(Number(depositAccountAfterWithdraw.amount)).toBe(0);
  });

  it("create stake pool test", async () => {
    const tx = await stakingService.stakeAmount(INITIAL_DEPOSIT_AMOUNT);
    const stakingAccount = await stakingService.getUserStakingAccount();
    const stakeCrnchAmount = 50_000;
    const stakeBNAmount = stakeCrnchAmount * 10 ** 8;
    const tx2 = await createStakingPool(
      stakingProgram,
      COORDINATOR_KEYPAIR,
      stakingAccount
    );
    let stakingPool = await stakingService.getCoordinatorStakingPool(
      COORDINATOR_KEYPAIR.publicKey
    );

    expect(stakingPool.coordinator.toBase58()).toBe(
      COORDINATOR_KEYPAIR.publicKey.toBase58()
    );
    expect(stakingPool.coordinatorStakingAccount.toBase58()).toBe(
      stakingAccount.toBase58()
    );
    expect(stakingPool.totalStaked.toNumber()).toBe(0);
    expect(stakingPool.totalSelfStaked.toNumber()).toBe(0);
    expect(stakingPool.totalShares.toNumber()).toBe(0);
    expect(stakingPool.totalSelfShares.toNumber()).toBe(0);
    expect(stakingPool.positions.length).toBe(0);
    expect(stakingPool.payoutEvents.length).toBe(0);

    /////////////
    // Stake on yourself
    //////////////
    let tx3 = await stakingService.addStakeToPool(
      COORDINATOR_KEYPAIR.publicKey,
      stakeBNAmount
    );

    // check pool state
    stakingPool = await stakingService.getCoordinatorStakingPool(
      COORDINATOR_KEYPAIR.publicKey
    );

    expect(stakingPool.totalStaked.toNumber()).toBe(stakeBNAmount);
    expect(stakingPool.totalShares.toNumber()).toBe(4463338855176);
    expect(stakingPool.positions.length).toBe(1);
    expect(stakingPool.totalSelfShares.toNumber()).toBe(4463338855176);
    expect(stakingPool.totalSelfStaked.toNumber()).toBe(stakeBNAmount);

    // check staking account state
    let stakingPositions = await stakingService.getUserStakingPositions();
    expect(stakingPositions.totalCrnchStaked.toNumber()).toBe(5000000000000);
    expect(stakingPositions.positions.length).toBe(1);
    expect(stakingPositions.positions[0].crnchStaked.toNumber()).toBe(
      5000000000000
    );
    expect(stakingPositions.positions[0].sharesAquired.toNumber()).toBe(
      4463338855176
    );

    await stakingService.removeStakeFromPool(
      COORDINATOR_KEYPAIR.publicKey,
      stakingPositions.positions[0].sharesAquired.toNumber()
    );

    // check pool state
    stakingPool = await stakingService.getCoordinatorStakingPool(
      COORDINATOR_KEYPAIR.publicKey
    );
    expect(stakingPool.totalStaked.toNumber()).toBe(0);
    expect(stakingPool.totalShares.toNumber()).toBe(0);
    expect(stakingPool.positions.length).toBe(0);
    expect(stakingPool.totalSelfShares.toNumber()).toBe(0);
    expect(stakingPool.totalSelfStaked.toNumber()).toBe(0);

    // check staking account state
    stakingPositions = await stakingService.getUserStakingPositions();
    expect(stakingPositions.totalCrnchStaked.toNumber()).toBe(0);
    expect(stakingPositions.positions.length).toBe(0);
  });
});
