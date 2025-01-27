import * as anchor from "@coral-xyz/anchor";
import { IdlAccounts, Program } from "@coral-xyz/anchor";
import { Keypair } from "@solana/web3.js";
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
} from "../app/services/crunch.service";
import {
  approveCoordinator,
  registerCoordinator,
} from "../app/services/coordinator.service";

type LeaderboardEntry =
  IdlAccounts<Coordinator>["leaderboard"]["entries"][number];

describe("Crunch lifecycle", () => {
  const slug = "mid-one-for-payout";
  const DEPOSIT_AMOUNT = 5_000;
  const DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION = DEPOSIT_AMOUNT * 10 ** 6;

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
          slug: slug,
          name: "Mid One",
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
      slug: slug,
      name: "Mid One",
      description: "Mid one crunch",
      payoutAmount,
    });

    expect(crunch.slug).toBe(slug);
    expect(crunch.state.created).not.toBeNull();
  });

  it("registers a cruncher", async () => {
    const tx = await crunchService.registerCruncher(slug, "boris");
    log.info("registered cruncher", tx);
    const wallet = (coordinatorProgram.provider as anchor.AnchorProvider)
      .wallet;

    const crunch = await crunchService.getCrunch(slug);
    const cruncher = await crunchService.getCruncher(wallet.publicKey);

    log.info("crunch", crunch);
    log.info("crunchers in crunch", crunch.crunch.crunchers);
    log.info("cruncher", cruncher);
    expect(crunch.crunch.crunchers.length).toBe(1);
    expect(crunch.crunch.crunchers[0].toBase58()).toBe(
      cruncher.address.toBase58()
    );
    expect(cruncher.account.name).toBe("boris");
  });

  it("starts a crunch before the deposit is made, should fail", async () => {
    const crunch = await crunchService.getCrunch(slug);
    log.info("crunch start", crunch, crunch.crunch.payoutAmount);

    await expect(
      async () => await crunchService.startCrunch(slug)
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

    log.info("usdc token depositing", slug, DEPOSIT_AMOUNT);
    const tx = await crunchService.depositRewardUsdc(slug, DEPOSIT_AMOUNT);
    log.info("deposited usdc", tx);

    log.info("usdc token account balance", usdcTokenAccount);

    const crunch = (await crunchService.getCrunch(slug)).crunch;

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
      async () => await crunchServiceWithWrongAuthority.startCrunch(slug)
    ).rejects.toThrow("OnlyAdminCanStartTheCrunch");
  });

  it("starts a crunch after the deposit is made", async () => {
    const startTx = await crunchService.startCrunch(slug);
    log.info("started crunch", startTx);

    const crunch = (await crunchService.getCrunch(slug)).crunch;
    log.info("started crunch", crunch, crunch.state.started);
    log.info("started crunch state", crunch.state.started);
    expect(crunch.state.started).not.toBeUndefined();
  });

  it("errors when withdraws usdc from the reward vault while the crunch is not ended", async () => {
    await expect(
      async () => await crunchService.withdrawUsdcFromCrunch(slug, 1000)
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
      async () => await crunchServiceWithWrongAuthority.endCrunch(slug)
    ).rejects.toThrow("OnlyAdminCanEndTheCrunch");
  });

  it("ends a crunch", async () => {
    const tx = await crunchService.endCrunch(slug);
    log.info("ended crunch", tx);

    const crunch = (await crunchService.getCrunch(slug)).crunch;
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

    const tx = await crunchService.uploadLeaderboard(slug, entries);
    log.info("uploaded leaderboard", tx);

    const crunch = (await crunchService.getCrunch(slug)).crunch;
    expect(crunch.state.leaderboardUploaded).not.toBeUndefined();

    const [leaderboardAddress, leaderboard] =
      await crunchService.getLeaderboard(slug);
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

    const crunch = (await crunchServiceWithWrongAuthority.getCrunch(slug))
      .crunch;
    log.info("crunch", crunch);
    await expect(
      async () => await crunchServiceWithWrongAuthority.payoutRewards(slug)
    ).rejects.toThrow("OnlyAdminCanPayoutRewards");
  });

  it("payouts the rewards for a crunch", async () => {
    let crunchWithAddress = await crunchService.getCrunch(slug);
    log.info("crunch", crunchWithAddress.crunch);

    const [rewards_paid_out, number_payouts] =
      await crunchService.payoutRewards(slug);

    log.info("payouted rewards", rewards_paid_out, number_payouts);

    crunchWithAddress = await crunchService.getCrunch(slug);
    expect(crunchWithAddress.crunch.state.distributed).not.toBeUndefined();

    const [leaderboardAddress, leaderboard] =
      await crunchService.getLeaderboard(slug);
    expect(leaderboard.entries[0].paidout).toBe(true);
    expect(leaderboard.entries[1].paidout).toBe(true);

    log.info("leaderboard", leaderboard);

    expect(leaderboard.distributedRewards).toBe(rewardFunction(300));
    expect(rewards_paid_out).toBe(300);
    expect(number_payouts).toBe(2);

    const vaultAccount = await getAccount(
      coordinatorProgram.provider.connection,
      crunchWithAddress.crunch.rewardVault
    );
    expect(Number(vaultAccount.amount)).toBe(
      DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION -
        rewardFunction(100) -
        rewardFunction(200)
    );

    crunchWithAddress = await crunchService.getCrunch(slug);
    log.info("crunch", crunchWithAddress.crunch);
    expect(crunchWithAddress.crunch.state.distributed).not.toBeUndefined();
  });

  it("payouts the rewards for a crunch again, should fail", async () => {
    const crunchWithAddress = await crunchService.getCrunch(slug);
    const crunch = crunchWithAddress.crunch;
    log.info("crunch", crunch);
    const result = await crunchService.payoutRewards(crunch.slug);
    expect(result.length).toBe(2);
    expect(result[0]).toBe(0);
    expect(result[1]).toBe(0);
  });

  it("distributes the margins for a crunch", async () => {
    const config = await crunchService.getCoordinatorConfig();

    const tx = await crunchService.payoutMargin(slug, AUTHORITY_KEYPAIR);
    log.info("distributed margins", tx);

    const crunchWithAddress = await crunchService.getCrunch(slug);
    const crunch = crunchWithAddress.crunch;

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
