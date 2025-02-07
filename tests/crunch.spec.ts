/* eslint-disable @typescript-eslint/no-require-imports */
import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, IdlAccounts, Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token/";

import log from "loglevel";
import { setLevel } from "../lib/utils/logging";

import { Coordinator } from "../target/types/coordinator";

//setLevel("error");

import { requestAirdrop } from "../app/utils/utils";
import {
  waitForConfirmation,
  usdcInLowestDenomination,
} from "../lib/utils/utils";

import {
  AUTHORITY_KEYPAIR,
  COORDINATOR_KEYPAIR_FOR_STAKING as COORDINATOR_KEYPAIR_FOR_CRUNCH,
  USDC_TOKEN,
  USER_KEYPAIR,
  USER_PUBKEY,
} from "../app/constants_localnet";

import {
  CrunchServiceWithContext,
  CrunchService,
  CruncherDoesNotExistError,
  CruncherNotRegisteredError,
} from "../lib/services/crunch.service";

import {
  approveCoordinator,
  registerCoordinator,
  getCoordinator,
  getCoordinatorAddress,
} from "../lib/services/coordinator.service";
import { CrunchAccountService } from "../lib/services/crunch.account.service";

import { Prize } from "../lib/services/repository/types";
import {
  getPrizes,
  getLastPrizeTimestamp,
} from "../lib/services/repository/payoutprizes.mock";

import { setupProgram } from "./spec.utils";

type LeaderboardEntry =
  IdlAccounts<Coordinator>["leaderboard"]["entries"][number];

describe("Crunch lifecycle", () => {
  const crunchName = "mid-one-for-payout";
  const DEPOSIT_AMOUNT = 5_000;
  const DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION = DEPOSIT_AMOUNT * 10 ** 6;
  const CRUNCHER_NAME = "boris";

  let crunchAddress: PublicKey;

  let crunchServiceWithCoordinatorWallet: CrunchService;
  let crunchServiceWithAuthorityWallet: CrunchService;
  let crunchAccountService: CrunchAccountService;

  let crunchServiceWithUserWallet: CrunchService;
  let programWithUserKeypair: Program<Coordinator>;

  const rewardFunction = (points: number) => points * 100;

  beforeAll(async () => {
    // ***** SETUP COORDINATOR WALLET AND PROGRAM *****
    crunchServiceWithCoordinatorWallet = CrunchServiceWithContext({
      program: await setupProgram(COORDINATOR_KEYPAIR_FOR_CRUNCH),
      USDC_TOKEN,
    });

    crunchAccountService =
      crunchServiceWithCoordinatorWallet.getAccountService();

    const coordinatorWallet = (
      crunchServiceWithCoordinatorWallet.getProgram().provider as AnchorProvider
    ).wallet;

    log.info(
      "coordinator program wallet key",
      coordinatorWallet.publicKey.toBase58()
    );

    // ***** SETUP AUTHORITY WALLET AND PROGRAM *****

    crunchServiceWithAuthorityWallet = CrunchServiceWithContext({
      program: await setupProgram(AUTHORITY_KEYPAIR),
      USDC_TOKEN,
    });

    const authorityWallet = (
      crunchServiceWithAuthorityWallet.getProgram().provider as AnchorProvider
    ).wallet;

    log.info(
      "authority program wallet key",
      authorityWallet.publicKey.toBase58()
    );

    //SETUP USER/HACKER PROGRAM
    programWithUserKeypair = await setupProgram(USER_KEYPAIR);
    crunchServiceWithUserWallet = CrunchServiceWithContext({
      program: programWithUserKeypair,
      USDC_TOKEN,
    });

    // ***** SETUP CONNECTION *****

    const connection =
      crunchServiceWithCoordinatorWallet.getProgram().provider.connection;

    await requestAirdrop(
      connection,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey,
      1
    );

    await requestAirdrop(connection, USER_KEYPAIR.publicKey, 1);

    log.info(
      "using coordinator keypair",
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey.toBase58()
    );

    crunchAddress = await crunchAccountService.getCrunchAddress(crunchName);
  });

  it("asserts an existing coordinator config and coordinator", async () => {
    const config = await crunchAccountService.getCoordinatorConfig();
    log.info("coordinator config", config);
    expect(config.usdcMint.toBase58()).toBe(USDC_TOKEN.toBase58());
  });

  it("creates a registered coordinator", async () => {
    const coordinatorTx = await registerCoordinator(
      crunchServiceWithCoordinatorWallet.getProgram(),
      "coordinator for crunch spec"
    );
    expect(coordinatorTx).not.toBeNull();
    log.info("coordinator transaction", coordinatorTx);

    const coordinator = await getCoordinator(
      crunchServiceWithAuthorityWallet.getProgram(),
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );

    const coordinatorAddress = getCoordinatorAddress(
      crunchServiceWithAuthorityWallet.getProgram(),
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    log.info(
      "coordinator registered",
      coordinatorAddress.toBase58(),
      coordinator.name,
      coordinator.authority.toBase58()
    );
    expect(coordinator.name).toBe("coordinator for crunch spec");
  });

  it("and then fails to create a crunch because the coordinator is not approved", async () => {
    await expect(
      async () =>
        await crunchServiceWithCoordinatorWallet.createCrunch({
          name: crunchName,
          description: "Mid one crunch",
          payoutAmount: usdcInLowestDenomination(100),
        })
    ).rejects.toThrow("OnlyApprovedCoordinatorsCanCreateCrunch");
  });

  it("creates a crunch with state created after approval", async () => {
    const program = crunchServiceWithAuthorityWallet.getProgram();
    log.info(
      "approving coordinator with authority wallet",
      (program.provider as AnchorProvider).wallet.publicKey.toBase58()
    );

    const approvedTx = await approveCoordinator(
      crunchServiceWithAuthorityWallet.getProgram(),
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    log.info("approved coordinator tx", approvedTx);

    const payoutAmount = usdcInLowestDenomination(100);
    const crunch = await crunchServiceWithCoordinatorWallet.createCrunch({
      name: crunchName,
      description: "Mid one crunch",
      payoutAmount,
    });

    expect(crunch.name).toBe(crunchName);
    expect(crunch.state.created).not.toBeNull();
  });

  it("adds a models by a cruncher that is not created yet, should fail", async () => {
    await expect(
      async () =>
        await crunchServiceWithCoordinatorWallet.addModel(
          USER_KEYPAIR.publicKey,
          crunchAddress,
          "model1",
          "submission1",
          "resource1",
          "id1",
          "GPU",
          "START"
        )
    ).rejects.toThrow(CruncherDoesNotExistError);
  });

  it("create a cruncher", async () => {
    await crunchServiceWithUserWallet.createCruncher(CRUNCHER_NAME);

    const program = crunchServiceWithUserWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;

    const cruncher = await crunchAccountService.getCruncher(wallet.publicKey);
    expect(cruncher.account.name).toBe(CRUNCHER_NAME);
  });

  it("fails to add a model by a direct call to the program because the cruncher is not registered", async () => {
    const cruncherAddress =
      crunchAccountService.getCruncherAddress(USER_PUBKEY);
    await expect(
      async () =>
        await programWithUserKeypair.methods
          .addModel("model1", "submission1", "resource1", "id1", "GPU", "START")
          .accounts({
            crunch: crunchAddress,
            cruncher: cruncherAddress,
          })
          .rpc()
    ).rejects.toThrow("CruncherNotRegisteredForCrunch");
  });

  it("adds a models by a cruncher that is not registered yet, should fail", async () => {
    const wallet = (
      crunchServiceWithUserWallet.getProgram().provider as anchor.AnchorProvider
    ).wallet;

    await expect(
      async () =>
        await crunchServiceWithUserWallet.addModel(
          wallet.publicKey,
          crunchAddress,
          "model1",
          "submission1",
          "resource1",
          "id1",
          "GPU",
          "START"
        )
    ).rejects.toThrow(CruncherNotRegisteredError);
  });

  it("registers a cruncher", async () => {
    const program = crunchServiceWithUserWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;

    const tx = await crunchServiceWithUserWallet.registerCruncher(
      wallet.publicKey,
      crunchAddress
    );
    log.info("registered cruncher", tx);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const cruncher = await crunchAccountService.getCruncher(wallet.publicKey);

    log.info("crunch", crunch);
    log.info("crunchers in crunch", crunch.crunchers);
    log.info("cruncher", cruncher);
    expect(crunch.crunchers.length).toBe(1);
    expect(crunch.crunchers[0].toBase58()).toBe(cruncher.address.toBase58());
  });

  it("adds a models by a cruncher that is registered for the crunch", async () => {
    const program = crunchServiceWithUserWallet.getProgram();
    const models = await program.account.model.all();
    log.info("models", models);
    expect(models.length).toBe(0);

    const wallet = (program.provider as anchor.AnchorProvider).wallet;

    const cruncher = await crunchAccountService.getCruncher(wallet.publicKey);

    log.info("adding model 1");
    const model_id_1 = "id_1";
    const addModel1tx = await crunchServiceWithUserWallet.addModel(
      wallet.publicKey,
      crunchAddress,
      model_id_1,
      "model1",
      "submission1",
      "resource1",
      "GPU",
      "START"
    );
    log.info("added model 1", addModel1tx);
    const model_1 = await crunchAccountService.getModel(
      cruncher.address,
      model_id_1
    );
    log.info("model_1 is", model_1);

    let crunchModels =
      await crunchAccountService.getCrunchModels(crunchAddress);
    expect(crunchModels.account.models.length).toBe(1);
    expect(crunchModels.account.models[0].modelKey.toBase58()).toBe(
      model_1.address.toBase58()
    );

    const model_id_2 = "id_2";
    log.info("adding model 2", addModel1tx);
    await crunchServiceWithUserWallet.addModel(
      wallet.publicKey,
      crunchAddress,
      model_id_2,
      "model2",
      "submission1",
      "resource1",
      "GPU",
      "START"
    );
    log.info("added model 2", addModel1tx);

    const model_2 = await crunchAccountService.getModel(
      cruncher.address,
      model_id_2
    );
    log.info("model_2 is", model_2);

    crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);
    expect(crunchModels.account.models.length).toBe(2);
    expect(crunchModels.account.models[1].modelKey.toBase58()).toBe(
      model_2.address.toBase58()
    );
  });

  it("updates a model by model_id", async () => {
    const wallet = (
      crunchServiceWithUserWallet.getProgram().provider as anchor.AnchorProvider
    ).wallet;

    const cruncher = await crunchAccountService.getCruncher(wallet.publicKey);

    const model_id_1 = "id_1";
    const model_1 = await crunchAccountService.getModel(
      cruncher.address,
      model_id_1
    );
    log.info("model_1 is", model_1);
    expect(model_1.account.resourceId).toBe("resource1");

    let crunchModels =
      await crunchAccountService.getCrunchModels(crunchAddress);
    expect(crunchModels.account.models.length).toBe(2);
    let activeModel = crunchModels.account.models[0];
    expect(activeModel.desiredState.start).not.toBeUndefined();
    expect(activeModel.desiredState.stop).toBeUndefined();

    const tx = await crunchServiceWithUserWallet.updateModel(
      wallet.publicKey,
      crunchAddress,
      model_id_1,
      "resource2",
      null,
      "STOP"
    );
    log.info("udpate model 1", tx);

    const model = await crunchAccountService.getModel(
      cruncher.address,
      model_id_1
    );
    expect(model.account.resourceId).toBe("resource2");
    expect(model.account.submissionId).toBe("submission1");

    crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);
    activeModel = crunchModels.account.models[0];
    log.info("activeModel after update", activeModel);
    expect(activeModel.desiredState.stop).not.toBeUndefined();
    expect(activeModel.desiredState.start).toBeUndefined();
  });

  it("adds a models but the cruncher is already over the max amount of models, should fail", async () => {
    log.warn("adding model 3");

    const program = crunchServiceWithUserWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;

    await expect(
      async () =>
        await crunchServiceWithUserWallet.addModel(
          wallet.publicKey,
          crunchAddress,
          "model3",
          "submission1",
          "resource1",
          "id1",
          "GPU",
          "START",
          -1
        )
    ).rejects.toThrow("CruncherAlreadyHasMaxModels");
  });

  it("starts a crunch before the deposit is made, should fail", async () => {
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    log.info("crunch start", crunch, crunch.payoutAmount);

    await expect(
      async () =>
        await crunchServiceWithCoordinatorWallet.startCrunch(crunchAddress)
    ).rejects.toThrow("RewardVaultInsufficientFunds");
  });

  it("deposits usdc into the crunch", async () => {
    const usdcTokenAccountAddress = await getAssociatedTokenAddressSync(
      USDC_TOKEN,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey,
      false
    );

    const program = crunchServiceWithCoordinatorWallet.getProgram();

    const usdcTokenAccount = await getAccount(
      program.provider.connection,
      usdcTokenAccountAddress
    );
    expect(Number(usdcTokenAccount.amount)).toBe(1001000000000);

    log.info("usdc token depositing", crunchName, DEPOSIT_AMOUNT);
    const tx = await crunchServiceWithCoordinatorWallet.depositRewardUsdc(
      crunchAddress,
      DEPOSIT_AMOUNT
    );
    await waitForConfirmation(
      tx,
      (program.provider as AnchorProvider).connection
    );
    log.info("deposited usdc", tx);

    log.info("usdc token account balance", usdcTokenAccount);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const vaultAccount = await getAccount(
      program.provider.connection,
      crunch.rewardVault
    );
    expect(Number(vaultAccount.amount)).toBe(
      DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION
    );
  });

  it("errors when started without wrong authority", async () => {
    //if the wallet is not the coordinator, it cannot find the coordinator account
    //and will throw an AccountNotInitialized error
    await expect(
      async () =>
        await crunchServiceWithAuthorityWallet.startCrunch(crunchAddress)
    ).rejects.toThrow("AccountNotInitialized.");
  });

  it("starts a crunch after the deposit is made", async () => {
    const startTx =
      await crunchServiceWithCoordinatorWallet.startCrunch(crunchAddress);
    log.info("started crunch in transaction", startTx);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    log.info("started crunch", crunch, crunch.state.started);
    log.info("started crunch state", crunch.state.started);
    expect(crunch.state.started).not.toBeUndefined();
  });

  it("errors when withdraws usdc from the reward vault while the crunch is not ended", async () => {
    await expect(
      async () =>
        await crunchServiceWithCoordinatorWallet.withdrawUsdcFromCrunch(
          crunchAddress,
          1000
        )
    ).rejects.toThrow("CrunchNotDistributed");
  });

  it("initializes a payout checkpoint", async () => {
    const lastPrizeTimestamp = await getLastPrizeTimestamp();
    const prizes = await getPrizes("0", lastPrizeTimestamp.toString());
    const tx =
      await crunchServiceWithCoordinatorWallet.payoutCheckpointInitialize(
        crunchAddress,
        0,
        lastPrizeTimestamp,
        prizes
      );
    log.info("initialized payout checkpoint", tx);

    const checkpoint =
      await crunchAccountService.getCurrentPayoutCheckpoint(crunchAddress);
    expect(checkpoint.prizes.length).toBe(prizes.length);
    expect(Number(checkpoint.startTimestamp)).toBe(0);
    expect(Number(checkpoint.endTimestamp)).toBe(lastPrizeTimestamp);
  });

  it("errors when ended with wrong authority", async () => {
    await expect(
      async () =>
        await crunchServiceWithAuthorityWallet.endCrunch(crunchAddress)
    ).rejects.toThrow("AccountNotInitialized.");
  });

  it("ends a crunch", async () => {
    const tx =
      await crunchServiceWithCoordinatorWallet.endCrunch(crunchAddress);
    log.info("ended crunch", tx);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    expect(crunch.state.ended).not.toBeUndefined();
  });

  xit("uploads the leaderboard for a crunch", async () => {
    const entries: LeaderboardEntry[] = [];
    entries.push({
      cruncher: COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey,
      position: 1,
      model: "model1",
      points: 100,
      paidout: false,
      reward: rewardFunction(100),
    });

    entries.push({
      cruncher: USER_PUBKEY,
      position: 2,
      model: "model1",
      points: 200,
      paidout: false,
      reward: rewardFunction(200),
    });

    const tx = await crunchServiceWithCoordinatorWallet.uploadLeaderboard(
      crunchAddress,
      entries
    );
    log.info("uploaded leaderboard", tx);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    expect(crunch.state.leaderboardUploaded).not.toBeUndefined();

    const leaderboardWithAddress = null;
    /*await crunchAccountService.getLeaderboard(crunchAddress);*/
    const leaderboard = leaderboardWithAddress.account;
    expect(leaderboard.entries.length).toBe(2);
    expect(leaderboard.entries[0].cruncher.toBase58()).toBe(
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey.toBase58()
    );
    expect(leaderboard.entries[0].position).toBe(1);
    expect(leaderboard.entries[0].model).toBe("model1");
    expect(leaderboard.entries[0].points).toBe(100);
    expect(leaderboard.entries[0].paidout).toBe(false);

    expect(leaderboard.totalRewards).toBe(
      rewardFunction(100) + rewardFunction(200)
    );
  });

  xit("payouts the rewards for a crunch with the wrong authority", async () => {
    /*await expect(
      async () => await crunchAccountService.payoutRewards(crunchAddress)
    ).rejects.toThrow("OnlyAdminCanPayoutRewards");*/
  });

  xit("payouts the rewards for a crunch", async () => {
    let crunch = await crunchAccountService.getCrunch(crunchAddress);
    log.info("crunch", crunch);

    const [rewards_paid_out, number_payouts] = [0, 0];
    /*await crunchAccountService.payoutRewards(crunchAddress);*/

    log.info("payouted rewards", rewards_paid_out, number_payouts);

    crunch = await crunchAccountService.getCrunch(crunchAddress);
    expect(crunch.state.distributed).not.toBeUndefined();

    const leaderboardWithAddress = null;
    /*await crunchAccountService.getLeaderboard(crunchAddress);*/
    const leaderboard = leaderboardWithAddress.account;
    expect(leaderboard.entries[0].paidout).toBe(true);
    expect(leaderboard.entries[1].paidout).toBe(true);

    log.info("leaderboard", leaderboard);

    expect(leaderboard.distributedRewards).toBe(rewardFunction(300));
    expect(rewards_paid_out).toBe(300);
    expect(number_payouts).toBe(2);

    const vaultAccount = await getAccount(
      (
        crunchServiceWithCoordinatorWallet.getProgram()
          .provider as AnchorProvider
      ).connection,
      crunch.rewardVault
    );
    expect(Number(vaultAccount.amount)).toBe(
      DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION -
        rewardFunction(100) -
        rewardFunction(200)
    );

    crunch = await crunchAccountService.getCrunch(crunchAddress);
    log.info("crunch", crunch);
    expect(crunch.state.distributed).not.toBeUndefined();
  });

  xit("payouts the rewards for a crunch again, should fail", async () => {
    /*const result =
      await crunchServiceWithCoordinatorWallet.payoutRewards(crunchAddress);
    expect(result.length).toBe(2);
    expect(result[0]).toBe(0);
    expect(result[1]).toBe(0);*/
  });

  it("distributes the margins for a crunch", async () => {
    const config = await crunchAccountService.getCoordinatorConfig();

    const tx = await crunchServiceWithCoordinatorWallet.payoutMargin(
      crunchAddress,
      AUTHORITY_KEYPAIR
    );
    log.info("distributed margins", tx);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    log.info(
      "fetching burn wallet token account for",
      config.burnWallet.toBase58()
    );

    const burnWalletTokenAccountAddress = await getAssociatedTokenAddressSync(
      USDC_TOKEN,
      config.burnWallet,
      false
    );

    const burnWalletTokenAccount = await getAccount(
      crunchServiceWithCoordinatorWallet.getProgram().provider.connection,
      burnWalletTokenAccountAddress
    );

    log.info(
      "burn wallet token account",
      burnWalletTokenAccountAddress.toBase58(),
      burnWalletTokenAccount.amount
    );
    expect(Number(burnWalletTokenAccount.amount)).toBe(
      (config.burnMarginPercentage * crunch.payoutAmount) / 100
    );

    log.info(
      "fetching foundation wallet token account for",
      config.foundationWallet.toBase58()
    );

    const foundationWalletTokenAccountAddress =
      await getAssociatedTokenAddressSync(
        USDC_TOKEN,
        config.foundationWallet,
        false
      );

    const foundationWalletTokenAccount = await getAccount(
      (
        crunchServiceWithCoordinatorWallet.getProgram()
          .provider as AnchorProvider
      ).connection,
      foundationWalletTokenAccountAddress
    );

    log.info(
      "foundation wallet token account",
      foundationWalletTokenAccountAddress.toBase58(),
      foundationWalletTokenAccount.amount
    );
    expect(Number(foundationWalletTokenAccount.amount)).toBe(
      (config.foundationMarginPercentage * crunch.payoutAmount) / 100
    );
  });
});
