import * as anchor from "@coral-xyz/anchor";
import { IdlAccounts, Program } from "@coral-xyz/anchor";
import { Keypair, PublicKey } from "@solana/web3.js";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token/";

import { Coordinator } from "../target/types/coordinator";
import log from "../app/utils/logging";

import { requestAirdrop, usdcInLowestDenomination } from "../app/utils/utils";
import {
  AUTHORITY_KEYPAIR,
  COORDINATOR_KEYPAIR_FOR_STAKING as COORDINATOR_KEYPAIR_FOR_CRUNCH,
  USDC_TOKEN,
  USER_PUBKEY,
} from "../app/constants_localnet";

import {
  CrunchServiceWithContext,
  CrunchService,
  CruncherDoesNotExistError,
  CruncherNotRegisteredError,
} from "../app/services/crunch.service";
import {
  approveCoordinator,
  registerCoordinator,
} from "../app/services/coordinator.service";

type LeaderboardEntry =
  IdlAccounts<Coordinator>["leaderboard"]["entries"][number];

describe("Crunch lifecycle", () => {
  const crunchName = "mid-one-for-payout";
  const DEPOSIT_AMOUNT = 5_000;
  const DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION = DEPOSIT_AMOUNT * 10 ** 6;
  const CRUNCHER_NAME = "boris";
  let crunchAddress: PublicKey;
  let coordinatorProgram: Program<Coordinator>;
  let crunchService: CrunchService;

  const rewardFunction = (points: number) => points * 100;

  beforeAll(async () => {
    const provider = anchor.AnchorProvider.env();
    anchor.setProvider(provider);
    coordinatorProgram = anchor.workspace.Coordinator as Program<Coordinator>;

    await requestAirdrop(
      coordinatorProgram.provider.connection,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey,
      1
    );

    log.info(
      "using coordinator keypair",
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey.toBase58()
    );

    crunchService = CrunchServiceWithContext({
      program: coordinatorProgram,
      USDC_TOKEN,
      COORDINATOR_KEYPAIR: COORDINATOR_KEYPAIR_FOR_CRUNCH,
    });

    crunchAddress = await crunchService.getCrunchAddress(crunchName);
  });

  it("asserts an existing coordinator config and coordinator", async () => {
    const config = await crunchService.getCoordinatorConfig();
    log.info("coordinator config", config);
    expect(config.usdcMint.toBase58()).toBe(USDC_TOKEN.toBase58());
  });

  it("creates a registered coordinator and then fails to create a crunch because the coordinator is not approved", async () => {
    const coordinator = await registerCoordinator(
      coordinatorProgram,
      COORDINATOR_KEYPAIR_FOR_CRUNCH,
      "coordinator for crunch spec"
    );

    expect(coordinator).not.toBeNull();
    log.info("coordinator", coordinator);

    await expect(
      async () =>
        await crunchService.createCrunch({
          name: crunchName,
          description: "Mid one crunch",
          payoutAmount: usdcInLowestDenomination(100),
        })
    ).rejects.toThrow("OnlyApprovedCoordinatorsCanCreateCrunch");
  });

  it("creates a crunch with state created after approval", async () => {
    const approvedTx = await approveCoordinator(
      coordinatorProgram,
      (coordinatorProgram.provider as anchor.AnchorProvider).wallet.publicKey,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    log.info("approved coordinator tx", approvedTx);

    const payoutAmount = usdcInLowestDenomination(100);
    const crunch = await crunchService.createCrunch({
      name: crunchName,
      description: "Mid one crunch",
      payoutAmount,
    });

    expect(crunch.name).toBe(crunchName);
    expect(crunch.state.created).not.toBeNull();
  });

  it("adds a models by a cruncher that is not created yet, should fail", async () => {
    const wallet = (coordinatorProgram.provider as anchor.AnchorProvider)
      .wallet;

    await expect(
      async () =>
        await crunchService.addModel(
          wallet.publicKey,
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
    const wallet = (coordinatorProgram.provider as anchor.AnchorProvider)
      .wallet;

    await crunchService.createCruncher(CRUNCHER_NAME);

    const cruncher = await crunchService.getCruncher(wallet.publicKey);
    expect(cruncher.account.name).toBe(CRUNCHER_NAME);
  });

  it("adds a models by a cruncher that is not registered yet, should fail", async () => {
    const wallet = (coordinatorProgram.provider as anchor.AnchorProvider)
      .wallet;

    await expect(
      async () =>
        await crunchService.addModel(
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
    const wallet = (coordinatorProgram.provider as anchor.AnchorProvider)
      .wallet;
    const tx = await crunchService.registerCruncher(
      wallet.publicKey,
      crunchAddress
    );
    log.info("registered cruncher", tx);

    const crunch = await crunchService.getCrunch(crunchAddress);
    const cruncher = await crunchService.getCruncher(wallet.publicKey);

    log.info("crunch", crunch);
    log.info("crunchers in crunch", crunch.crunchers);
    log.info("cruncher", cruncher);
    expect(crunch.crunchers.length).toBe(1);
    expect(crunch.crunchers[0].toBase58()).toBe(cruncher.address.toBase58());
  });

  it("adds a models by a cruncher that is registered for the crunch", async () => {
    const models = await coordinatorProgram.account.model.all();
    log.info("models", models);
    expect(models.length).toBe(0);

    const wallet = (coordinatorProgram.provider as anchor.AnchorProvider)
      .wallet;

    const cruncher = await crunchService.getCruncher(wallet.publicKey);

    log.info("adding model 1");
    const model_id_1 = "id_1";
    const addModel1tx = await crunchService.addModel(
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
    const model_1 = await crunchService.getModel(cruncher.address, model_id_1);
    log.info("model_1 is", model_1);

    let crunchModels = await crunchService.getCrunchModels(crunchAddress);
    expect(crunchModels.account.models.length).toBe(1);
    expect(crunchModels.account.models[0].modelKey.toBase58()).toBe(
      model_1.address.toBase58()
    );

    const model_id_2 = "id_2";
    log.info("adding model 2", addModel1tx);
    await crunchService.addModel(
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

    const model_2 = await crunchService.getModel(cruncher.address, model_id_2);
    log.info("model_2 is", model_2);

    crunchModels = await crunchService.getCrunchModels(crunchAddress);
    expect(crunchModels.account.models.length).toBe(2);
    expect(crunchModels.account.models[1].modelKey.toBase58()).toBe(
      model_2.address.toBase58()
    );
  });

  it("update a models by model_id", async () => {
    const wallet = (coordinatorProgram.provider as anchor.AnchorProvider)
      .wallet;

    const cruncher = await crunchService.getCruncher(wallet.publicKey);

    const model_id_1 = "id_1";
    const model_1 = await crunchService.getModel(cruncher.address, model_id_1);
    log.info("model_1 is", model_1);
    expect(model_1.account.resourceId).toBe("resource1");

    let crunchModels = await crunchService.getCrunchModels(crunchAddress);
    expect(crunchModels.account.models.length).toBe(2);
    let activeModel = crunchModels.account.models[0];
    expect(activeModel.desiredState.start).not.toBeUndefined();
    expect(activeModel.desiredState.stop).toBeUndefined();

    const tx = await crunchService.updateModel(
      wallet.publicKey,
      crunchAddress,
      model_id_1,
      "resource2",
      null,
      "STOP"
    );
    log.info("udpate model 1", tx);

    const model = await crunchService.getModel(cruncher.address, model_id_1);
    expect(model.account.resourceId).toBe("resource2");
    expect(model.account.submissionId).toBe("submission1");

    crunchModels = await crunchService.getCrunchModels(crunchAddress);
    activeModel = crunchModels.account.models[0];
    log.info("activeModel after update", activeModel);
    expect(activeModel.desiredState.stop).not.toBeUndefined();
    expect(activeModel.desiredState.start).toBeUndefined();
  });

  it("adds a models but the cruncher is already over the max amount of models, should fail", async () => {
    log.warn("adding model 3");

    const wallet = (coordinatorProgram.provider as anchor.AnchorProvider)
      .wallet;

    await expect(
      async () =>
        await crunchService.addModel(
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
    const crunch = await crunchService.getCrunch(crunchAddress);
    log.info("crunch start", crunch, crunch.payoutAmount);

    await expect(
      async () => await crunchService.startCrunch(crunchAddress)
    ).rejects.toThrow("RewardVaultInsufficientFunds");
  });

  it("deposits usdc into the crunch", async () => {
    const usdcTokenAccountAddress = await getAssociatedTokenAddressSync(
      USDC_TOKEN,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey,
      false
    );

    const usdcTokenAccount = await getAccount(
      coordinatorProgram.provider.connection,
      usdcTokenAccountAddress
    );
    expect(Number(usdcTokenAccount.amount)).toBe(1001000000000);

    log.info("usdc token depositing", crunchName, DEPOSIT_AMOUNT);
    const tx = await crunchService.depositRewardUsdc(
      crunchAddress,
      DEPOSIT_AMOUNT
    );
    log.info("deposited usdc", tx);

    log.info("usdc token account balance", usdcTokenAccount);

    const crunch = await crunchService.getCrunch(crunchAddress);

    const vaultAccount = await getAccount(
      coordinatorProgram.provider.connection,
      crunch.rewardVault
    );
    expect(Number(vaultAccount.amount)).toBe(
      DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION
    );
  });

  it("errors when started without wrong authority", async () => {
    const wrongAuthority = Keypair.generate();
    await requestAirdrop(
      coordinatorProgram.provider.connection,
      wrongAuthority.publicKey,
      1
    );

    const crunchServiceWithWrongAuthority = CrunchServiceWithContext({
      program: coordinatorProgram,
      USDC_TOKEN,
      COORDINATOR_KEYPAIR: wrongAuthority,
    });

    await expect(
      async () =>
        await crunchServiceWithWrongAuthority.startCrunch(crunchAddress)
    ).rejects.toThrow("OnlyAdminCanStartTheCrunch");
  });

  it("starts a crunch after the deposit is made", async () => {
    const startTx = await crunchService.startCrunch(crunchAddress);
    log.info("started crunch", startTx);

    const crunch = await crunchService.getCrunch(crunchAddress);
    log.info("started crunch", crunch, crunch.state.started);
    log.info("started crunch state", crunch.state.started);
    expect(crunch.state.started).not.toBeUndefined();
  });

  it("errors when withdraws usdc from the reward vault while the crunch is not ended", async () => {
    await expect(
      async () =>
        await crunchService.withdrawUsdcFromCrunch(crunchAddress, 1000)
    ).rejects.toThrow("CrunchNotDistributed");
  });

  it("errors when ended with wrong authority", async () => {
    const wrongAuthority = Keypair.generate();
    await requestAirdrop(
      coordinatorProgram.provider.connection,
      wrongAuthority.publicKey,
      1
    );

    const crunchServiceWithWrongAuthority = CrunchServiceWithContext({
      program: coordinatorProgram,
      USDC_TOKEN,
      COORDINATOR_KEYPAIR: wrongAuthority,
    });

    await expect(
      async () => await crunchServiceWithWrongAuthority.endCrunch(crunchAddress)
    ).rejects.toThrow("OnlyAdminCanEndTheCrunch");
  });

  it("ends a crunch", async () => {
    const tx = await crunchService.endCrunch(crunchAddress);
    log.info("ended crunch", tx);

    const crunch = await crunchService.getCrunch(crunchAddress);
    expect(crunch.state.ended).not.toBeUndefined();
  });

  it("uploads the leaderboard for a crunch", async () => {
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

    const tx = await crunchService.uploadLeaderboard(crunchAddress, entries);
    log.info("uploaded leaderboard", tx);

    const crunch = await crunchService.getCrunch(crunchAddress);
    expect(crunch.state.leaderboardUploaded).not.toBeUndefined();

    const leaderboardWithAddress =
      await crunchService.getLeaderboard(crunchAddress);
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

  it("payouts the rewards for a crunch with the wrong authority", async () => {
    const wrongAuthority = Keypair.generate();
    await requestAirdrop(
      coordinatorProgram.provider.connection,
      wrongAuthority.publicKey,
      1
    );

    const crunchServiceWithWrongAuthority = CrunchServiceWithContext({
      program: coordinatorProgram,
      USDC_TOKEN,
      COORDINATOR_KEYPAIR: wrongAuthority,
    });

    const crunch =
      await crunchServiceWithWrongAuthority.getCrunch(crunchAddress);
    log.info("crunch", crunch);
    await expect(
      async () =>
        await crunchServiceWithWrongAuthority.payoutRewards(crunchAddress)
    ).rejects.toThrow("OnlyAdminCanPayoutRewards");
  });

  it("payouts the rewards for a crunch", async () => {
    let crunch = await crunchService.getCrunch(crunchAddress);
    log.info("crunch", crunch);

    const [rewards_paid_out, number_payouts] =
      await crunchService.payoutRewards(crunchAddress);

    log.info("payouted rewards", rewards_paid_out, number_payouts);

    crunch = await crunchService.getCrunch(crunchAddress);
    expect(crunch.state.distributed).not.toBeUndefined();

    const leaderboardWithAddress =
      await crunchService.getLeaderboard(crunchAddress);
    const leaderboard = leaderboardWithAddress.account;
    expect(leaderboard.entries[0].paidout).toBe(true);
    expect(leaderboard.entries[1].paidout).toBe(true);

    log.info("leaderboard", leaderboard);

    expect(leaderboard.distributedRewards).toBe(rewardFunction(300));
    expect(rewards_paid_out).toBe(300);
    expect(number_payouts).toBe(2);

    const vaultAccount = await getAccount(
      coordinatorProgram.provider.connection,
      crunch.rewardVault
    );
    expect(Number(vaultAccount.amount)).toBe(
      DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION -
        rewardFunction(100) -
        rewardFunction(200)
    );

    crunch = await crunchService.getCrunch(crunchAddress);
    log.info("crunch", crunch);
    expect(crunch.state.distributed).not.toBeUndefined();
  });

  it("payouts the rewards for a crunch again, should fail", async () => {
    const result = await crunchService.payoutRewards(crunchAddress);
    expect(result.length).toBe(2);
    expect(result[0]).toBe(0);
    expect(result[1]).toBe(0);
  });

  it("distributes the margins for a crunch", async () => {
    const config = await crunchService.getCoordinatorConfig();

    const tx = await crunchService.payoutMargin(
      crunchAddress,
      AUTHORITY_KEYPAIR
    );
    log.info("distributed margins", tx);

    const crunch = await crunchService.getCrunch(crunchAddress);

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
      coordinatorProgram.provider.connection,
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
      coordinatorProgram.provider.connection,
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
