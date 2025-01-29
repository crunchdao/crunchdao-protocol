//implement staking tests
import * as anchor from "@coral-xyz/anchor";
import {
  AnchorProvider,
  IdlAccounts,
  Program,
  Wallet,
} from "@coral-xyz/anchor";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token/";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";

import { waitForConfirmation } from "../app/utils/utils";
import log from "../app/utils/logging";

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
  getStakingConfig,
  createStakingPool,
} from "../app/services/staking.service";
import { requestAirdrop } from "../app/utils/utils";

import { Staking } from "../target/types/staking";
type StakingConfig = IdlAccounts<Staking>["stakingConfig"];
// eslint-disable-next-line @typescript-eslint/no-require-imports
const IDL = require("../target/idl/staking.json");

const INITIAL_DEPOSIT_AMOUNT = 5000;

describe("Staking admin", () => {
  it("creates a staking config", async () => {
    const provider = anchor.AnchorProvider.env();
    const stakingProgram = new Program<Staking>(IDL, provider);

    const config: StakingConfig = {
      bump: 255,
      crnchMint: CRNCH_TOKEN,
    };

    const tx = await createStakingConfig(
      stakingProgram,
      AUTHORITY_KEYPAIR,
      config
    );
    log.info("created staking config", tx);

    const configOnChain = await getStakingConfig(stakingProgram);
    expect(configOnChain.crnchMint.toBase58()).toBe(CRNCH_TOKEN.toBase58());
  });
});

describe("Staking User", () => {
  let stakingProgram: Program<Staking>;
  let stakingService: StakingService;

  beforeAll(async () => {
    const provider = anchor.AnchorProvider.env();

    log.info("created staking config");

    log.info("using keypair", USER_KEYPAIR.publicKey.toBase58());

    const signature = await provider.connection.requestAirdrop(
      USER_KEYPAIR.publicKey,
      10 * LAMPORTS_PER_SOL
    );
    await waitForConfirmation(signature, provider.connection);
    log.info("airdropped in transaction", signature);

    const wallet = new Wallet(USER_KEYPAIR);
    log.info("wallet for custom provider", wallet.publicKey.toBase58());
    // Create a new provider with the wallet
    const customProvider = new AnchorProvider(
      provider.connection,
      wallet,
      provider.opts
    );

    anchor.setProvider(customProvider);
    stakingProgram = anchor.workspace.Staking as Program<Staking>;

    log.info(
      "using wallet keypair",
      (stakingProgram.provider as AnchorProvider).wallet.publicKey.toBase58()
    );

    log.info("stakingProgram", stakingProgram.programId.toBase58());

    stakingService = StakingServiceWithContext({
      program: stakingProgram,
      CRNCH_TOKEN,
    });

    log.info("getting account", USER_KEYPAIR.publicKey.toBase58());
    const account = await provider.connection.getAccountInfo(
      USER_KEYPAIR.publicKey
    );
    if (!account) {
      log.error("account not found");
    } else {
      log.info("keypair account lamports", account?.lamports);
    }

    const crunchTokenAccountAddress = await getAssociatedTokenAddressSync(
      CRNCH_TOKEN,
      USER_KEYPAIR.publicKey,
      false
    );
    const tokenAccount = await getAccount(
      provider.connection,
      crunchTokenAccountAddress
    );

    log.info(
      "token account",
      tokenAccount.amount,
      tokenAccount.address.toBase58()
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
    expect(stakingPool.events.length).toBe(0);

    /////////////
    // Stake on yourself
    //////////////
    await stakingService.addStakeToPool(COORDINATOR_KEYPAIR.publicKey, 10000);

    // check pool state
    stakingPool = await stakingService.getCoordinatorStakingPool(
      COORDINATOR_KEYPAIR.publicKey
    );
    expect(stakingPool.totalStaked.toNumber()).toBe(10000);
    expect(stakingPool.totalShares.toNumber()).toBe(10000);
    expect(stakingPool.positions.length).toBe(1);
    expect(stakingPool.totalSelfShares.toNumber()).toBe(10000);
    expect(stakingPool.totalSelfStaked.toNumber()).toBe(10000);

    // check staking account state
    let stakingPositions = await stakingService.getUserStakingPositions();
    expect(stakingPositions.totalCrnchStaked.toNumber()).toBe(10000);
    expect(stakingPositions.positions.length).toBe(1);
    expect(stakingPositions.positions[0].crnchStaked.toNumber()).toBe(10000);
    expect(stakingPositions.positions[0].sharesAquired.toNumber()).toBe(10000);

    await stakingService.removeStakeFromPool(
      COORDINATOR_KEYPAIR.publicKey,
      10000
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
