/* eslint-disable @typescript-eslint/no-require-imports */
import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token/";

import log from "loglevel";
import { setLevel } from "../lib/utils/logging";

import { Coordinator } from "../target/types/coordinator";

setLevel("silent");

import { requestAirdrop } from "../app/utils/utils";
import {
  waitForConfirmation,
  usdcInLowestDenomination,
} from "../lib/utils/utils";

import {
  AUTHORITY_KEYPAIR,
  COORDINATOR_HACKER_KEYPAIR,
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

import { signModel } from "../lib/services/crunch.sign";

import {
  getPrizes,
  getLastPrizeTimestamp,
} from "../lib/services/repository/payoutprizes.mock";

import { setupProgram } from "./spec.utils";
import { loadKeypair } from "../app/utils/keys";
import { cruncherDataFromService } from "./crunch.spec.helpers";

export const USER_WITHTOKENACCOUNTS_KEYPAIR = loadKeypair(
  "./accounts/user-without_atas-keypair.json"
);

const MODEL_SIGNER_KEYPAIR = loadKeypair(
  "./accounts/api-data-siger-keypair.json"
);

type SignatureResult = {
  publicKey: PublicKey;
  signature: string;
};

const signModelWithApiDataSigner = (
  cruncher_pubkey: PublicKey,
  code_submission_id: string,
  resource_id: string,
  timestamp: number
): SignatureResult => {
  return {
    publicKey: MODEL_SIGNER_KEYPAIR.publicKey,
    signature: signModel(
      MODEL_SIGNER_KEYPAIR,
      cruncher_pubkey,
      code_submission_id,
      resource_id,
      timestamp
    ),
  };
};

describe("Crunch lifecycle", () => {
  const crunchName = "mid-one-for-payout";
  const DEPOSIT_AMOUNT = 5_000;
  const DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION = DEPOSIT_AMOUNT * 10 ** 6;
  const CRUNCHER_NAME = "boris";

  let crunchAddress: PublicKey;

  let crunchServiceWithCoordinatorWallet: CrunchService;
  let crunchServiceWithCoordinatorHackerWallet: CrunchService;
  let crunchServiceWithAuthorityWallet: CrunchService;
  let crunchServiceWithUserWithoutTokenAccountsWallet: CrunchService;
  let crunchAccountService: CrunchAccountService;

  let crunchServiceWithUserWallet: CrunchService;
  let programWithUserKeypair: Program<Coordinator>;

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

    crunchServiceWithCoordinatorHackerWallet = CrunchServiceWithContext({
      program: await setupProgram(COORDINATOR_HACKER_KEYPAIR),
      USDC_TOKEN,
    });
    // ***** SETUP AUTHORITY WALLET AND PROGRAM *****

    crunchServiceWithAuthorityWallet = CrunchServiceWithContext({
      program: await setupProgram(AUTHORITY_KEYPAIR),
      USDC_TOKEN,
    });

    const authorityWallet = (
      crunchServiceWithAuthorityWallet.getProgram().provider as AnchorProvider
    ).wallet;

    //SETUP USER PROGRAM
    programWithUserKeypair = await setupProgram(USER_KEYPAIR);
    crunchServiceWithUserWallet = CrunchServiceWithContext({
      program: programWithUserKeypair,
      USDC_TOKEN,
    });

    //SETUP USER WITHOUT TOKENACCOUNTS PROGRAM
    crunchServiceWithUserWithoutTokenAccountsWallet = CrunchServiceWithContext({
      program: await setupProgram(USER_WITHTOKENACCOUNTS_KEYPAIR),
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

    await requestAirdrop(connection, COORDINATOR_HACKER_KEYPAIR.publicKey, 1);

    await requestAirdrop(connection, USER_KEYPAIR.publicKey, 1);

    await requestAirdrop(
      connection,
      USER_WITHTOKENACCOUNTS_KEYPAIR.publicKey,
      1
    );

    log.info(
      "KEYPAIRS:: authority, coordinator, cruncher",
      authorityWallet.publicKey.toBase58(),
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey.toBase58(),
      USER_KEYPAIR.publicKey.toBase58()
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
          payoutAmount: usdcInLowestDenomination(100),
        })
    ).rejects.toThrow("OnlyApprovedCoordinatorsCanCreateCrunch");
  });

  it("registers and approves a hacker coordinator", async () => {
    const program = crunchServiceWithCoordinatorHackerWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;

    const tx = await registerCoordinator(program, "hacker coordinator");

    const approvedTx = await approveCoordinator(
      crunchServiceWithAuthorityWallet.getProgram(),
      wallet.publicKey
    );
    log.info("approved coordinator tx", approvedTx);

    const coordinator = await getCoordinator(program, wallet.publicKey);
    expect(coordinator.name).toBe("hacker coordinator");
  });

  it("declines a coordinator registration with wrong authority", async () => {
    await expect(
      async () =>
        await approveCoordinator(
          crunchServiceWithCoordinatorHackerWallet.getProgram(),
          COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
        )
    ).rejects.toThrow("OnlyOwnerCanApproveCoordinator");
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
      payoutAmount,
    });

    expect(crunch.name).toBe(crunchName);
    expect(crunch.state.created).not.toBeNull();
  });

  it("adds a models by a cruncher that is not created yet, should fail", async () => {
    const signatureResponse = await signModelWithApiDataSigner(
      USER_KEYPAIR.publicKey,
      "submission1",
      "resource1",
      Date.now()
    );

    await expect(
      async () =>
        await crunchServiceWithCoordinatorWallet.addModel(
          USER_KEYPAIR.publicKey,
          crunchAddress,
          "id1",
          signatureResponse.signature,
          "submission1",
          "resource1",
          "GPU",
          "START"
        )
    ).rejects.toThrow(CruncherDoesNotExistError);
  });

  it("create crunchers", async () => {
    await crunchServiceWithUserWallet.createCruncher(CRUNCHER_NAME);

    const program = crunchServiceWithUserWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;

    const cruncher = await crunchAccountService.getCruncher(wallet.publicKey);
    expect(cruncher.account.name).toBe(CRUNCHER_NAME);

    await crunchServiceWithUserWithoutTokenAccountsWallet.createCruncher(
      CRUNCHER_NAME + " without atas"
    );
  });

  it("fails to add a model by a direct call to the program because the cruncher is not registered", async () => {
    const cruncherAddress =
      crunchAccountService.getCruncherAddress(USER_PUBKEY);

    const signatureResponse = signModelWithApiDataSigner(
      cruncherAddress,
      "submission1",
      "resource1",
      Date.now()
    );

    log.info(
      "encrypted model",
      signatureResponse.publicKey.toBase58(),
      signatureResponse.signature
    );
    await expect(
      async () =>
        await programWithUserKeypair.methods
          .addModel(
            "id1",
            signatureResponse.signature,
            "submission1",
            "resource1",
            "GPU",
            "START"
          )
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

    const cruncherAddress = await crunchAccountService.getCruncherAddress(
      wallet.publicKey
    );

    const signatureResponse = signModelWithApiDataSigner(
      cruncherAddress,
      "submission1",
      "resource1",
      Date.now()
    );

    await expect(
      async () =>
        await crunchServiceWithUserWallet.addModel(
          wallet.publicKey,
          crunchAddress,
          "id1",
          signatureResponse.signature,
          "submission1",
          "resource1",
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
      crunchAddress,
      "cruncher for crunch spec"
    );
    log.info("registered cruncher", tx);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const cruncher = await crunchAccountService.getCruncher(wallet.publicKey);

    log.info("crunch", crunch);
    log.info("crunchers in crunch", crunch.crunchers);
    log.info("cruncher", cruncher);
    expect(crunch.crunchers.length).toBe(1);
    expect(crunch.crunchers[0].toBase58()).toBe(cruncher.address.toBase58());

    const programWithoutTokenAccounts =
      crunchServiceWithUserWithoutTokenAccountsWallet.getProgram();
    const walletWithoutTokenAccounts = (
      programWithoutTokenAccounts.provider as anchor.AnchorProvider
    ).wallet;

    await crunchServiceWithUserWithoutTokenAccountsWallet.registerCruncher(
      walletWithoutTokenAccounts.publicKey,
      crunchAddress,
      "cruncher without atas"
    );
  });

  it("adds a models by a cruncher that is registered for the crunch", async () => {
    const program = crunchServiceWithUserWallet.getProgram();
    const models = await program.account.model.all();
    log.info("models", models);
    expect(models.length).toBe(0);

    const cruncherData = await cruncherDataFromService(
      crunchServiceWithUserWallet
    );

    const signatureResponse = signModelWithApiDataSigner(
      cruncherData.cruncherAddress,
      "submission1",
      "resource1",
      Date.now()
    );

    log.info("adding model 1");
    const model_id_1 = "id_1";
    const addModel1tx = await crunchServiceWithUserWallet.addModel(
      cruncherData.wallet.publicKey,
      crunchAddress,
      model_id_1,
      signatureResponse.signature,
      "submission1",
      "resource1",
      "GPU",
      "START"
    );
    log.info("added model 1", addModel1tx);
    const model_1 = await crunchAccountService.getModel(
      cruncherData.cruncherAddress,
      model_id_1
    );
    log.info("model_1 is", model_1);

    let crunchModels =
      await crunchAccountService.getCrunchModels(crunchAddress);
    expect(crunchModels.account.models.length).toBe(1);
    expect(crunchModels.account.models[0].modelKey.toBase58()).toBe(
      model_1.address.toBase58()
    );

    expect(
      async () =>
        await crunchServiceWithUserWallet.getCruncherModels(
          (
            crunchServiceWithCoordinatorHackerWallet.getProgram()
              .provider as AnchorProvider
          ).wallet.publicKey,
          crunchAddress
        )
    ).rejects.toThrow(CruncherDoesNotExistError);

    const model_id_2 = "id_2";
    log.info("adding model 2", addModel1tx);
    const cruncherWithTokenAccountData = await cruncherDataFromService(
      crunchServiceWithUserWithoutTokenAccountsWallet
    );

    const signatureResponse2 = signModelWithApiDataSigner(
      cruncherWithTokenAccountData.cruncherAddress,
      "submission1",
      "resource1",
      Date.now()
    );

    await crunchServiceWithUserWithoutTokenAccountsWallet.addModel(
      cruncherWithTokenAccountData.wallet.publicKey,
      crunchAddress,
      model_id_2,
      signatureResponse2.signature,
      "submission1",
      "resource1",
      "GPU",
      "START"
    );
    log.info("added model 2", addModel1tx);

    const model_2 = await crunchAccountService.getModel(
      cruncherWithTokenAccountData.cruncherAddress,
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
    const cruncherData = await cruncherDataFromService(
      crunchServiceWithUserWallet
    );

    const model_id_1 = "id_1";
    const model_1 = await crunchAccountService.getModel(
      cruncherData.cruncherAddress,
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

    const signatureResponse2 = signModelWithApiDataSigner(
      cruncherData.cruncherAddress,
      null,
      "resource2",
      Date.now()
    );

    const tx = await crunchServiceWithUserWallet.updateModel(
      cruncherData.wallet.publicKey,
      crunchAddress,
      model_id_1,
      signatureResponse2.signature,
      null,
      "resource2",
      "STOP"
    );
    log.info("udpate model 1", tx);

    const model = await crunchAccountService.getModel(
      cruncherData.cruncherAddress,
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

    const cruncher = await crunchAccountService.getCruncher(wallet.publicKey);
    const signatureResponse = signModelWithApiDataSigner(
      cruncher.address,
      "submission1",
      "resource1",
      Date.now()
    );

    //second model needs to be added for this cruncher
    await crunchServiceWithUserWallet.addModel(
      wallet.publicKey,
      crunchAddress,
      "id2",
      signatureResponse.signature,
      "submission1",
      "resource1",
      "GPU",
      "START"
    );

    await expect(
      async () =>
        await crunchServiceWithUserWallet.addModel(
          wallet.publicKey,
          crunchAddress,
          "id1",
          signatureResponse.signature,
          "submission1",
          "resource1",
          "GPU",
          "START"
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
    //and will throw an OnlyAdminCanStartTheCrunch error
    await expect(
      async () =>
        await crunchServiceWithCoordinatorHackerWallet.startCrunch(
          crunchAddress
        )
    ).rejects.toThrow("OnlyAdminCanStartTheCrunch");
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

  it("starts a crunch when the crunch state is started, should fail`", async () => {
    await expect(
      async () =>
        await crunchServiceWithCoordinatorWallet.startCrunch(crunchAddress)
    ).rejects.toThrow("InvalidCrunchStateToStart");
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

  it("cannot initialize a payout checkpoint if the previous checkpoint is not finished", async () => {
    //make sure not to payout to player id_2 we need that one pristine for later tests
    const prizes = await getPrizes("0", "1", "id_1");
    await crunchServiceWithCoordinatorWallet.payoutCheckpointInitialize(
      crunchAddress,
      0,
      1,
      prizes
    );

    await expect(
      async () =>
        await crunchServiceWithCoordinatorWallet.payoutCheckpointInitialize(
          crunchAddress,
          1,
          2,
          []
        )
    ).rejects.toThrow("PreviousCheckpointNotFinished");

    //finish the previous checkpoint for the next test
    await crunchServiceWithCoordinatorWallet.payoutCheckpointTransfer(
      crunchAddress,
      20
    );
  });

  it("initializes a payout checkpoint with the wrong owner/authority", async () => {
    await expect(
      async () =>
        await crunchServiceWithCoordinatorHackerWallet.payoutCheckpointInitialize(
          crunchAddress,
          0,
          1,
          []
        )
    ).rejects.toThrow("OnlyCrunchOwnerCanManagePayoutCheckpoint.");
  });

  it("initializes a payout checkpoint with too many prizes, should fail", async () => {
    const prizes = await getPrizes("0", "100", null, 16);

    await expect(
      async () =>
        await crunchServiceWithCoordinatorWallet.payoutCheckpointInitialize(
          crunchAddress,
          0,
          1,
          prizes
        )
    ).rejects.toThrow("TooManyPrizes");
  });

  it("initializes a payout checkpoint", async () => {
    setLevel("silent");
    const lastPrizeTimestamp = await getLastPrizeTimestamp();
    const prizes = await getPrizes("0", lastPrizeTimestamp.toString());
    log.info("prizes", prizes);
    const totalPrizeAmount = prizes.reduce(
      (acc, prize) => acc + Number(prize.prize),
      0
    );
    log.info("initializing payout checkpoint with prizes", prizes);
    const tx =
      await crunchServiceWithCoordinatorWallet.payoutCheckpointInitialize(
        crunchAddress,
        0,
        lastPrizeTimestamp,
        prizes
      );
    log.info("initialized payout checkpoint", tx);

    const checkpointAccountWithAddress =
      await crunchAccountService.getCurrentPayoutCheckpoint(crunchAddress);
    const checkpoint = checkpointAccountWithAddress.account;
    expect(checkpoint.prizes.length).toBe(prizes.length);
    expect(Number(checkpoint.startTimestamp)).toBe(0);
    expect(Number(checkpoint.endTimestamp)).toBe(lastPrizeTimestamp);
    const totalAmountInCheckpoint = checkpoint.prizes.reduce(
      (acc, prize) => acc + Number(prize.prize),
      0
    );
    expect(totalAmountInCheckpoint).toBe(totalPrizeAmount);
    setLevel("silent");
  });

  it("transfers a payout checkpoint with the wrong owner/authority, should fail", async () => {
    await expect(
      async () =>
        await crunchServiceWithCoordinatorHackerWallet.payoutCheckpointTransfer(
          crunchAddress,
          5
        )
    ).rejects.toThrow("OnlyCrunchOwnerCanManagePayoutCheckpoint");
  });

  it("transfers a payout checkpoint", async () => {
    //there is one the one user in the crunch, get the associated token account
    const program = crunchServiceWithUserWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;
    const usdcTokenAccountAddress = await getAssociatedTokenAddressSync(
      USDC_TOKEN,
      wallet.publicKey,
      false
    );
    let usdcTokenAccount = await getAccount(
      program.provider.connection,
      usdcTokenAccountAddress
    );
    const initialAmount = Number(usdcTokenAccount.amount);

    const wallet2 = (
      crunchServiceWithUserWithoutTokenAccountsWallet.getProgram()
        .provider as AnchorProvider
    ).wallet;

    const usdcTokenAccountAddress2 = await getAssociatedTokenAddressSync(
      USDC_TOKEN,
      wallet2.publicKey,
      false
    );

    log.info("usdcTokenAccountAddress2", usdcTokenAccountAddress2.toBase58());

    //token account was created in the previous test
    //transfers a payout checkpoint with the wrong owner/authority, should fail
    const tokenAccount2 = await getAccount(
      program.provider.connection,
      usdcTokenAccountAddress2
    );
    expect(Number(tokenAccount2.amount)).toBe(0);

    //process 5 prizes of the 10 in total created
    const tx1 =
      await crunchServiceWithCoordinatorWallet.payoutCheckpointTransfer(
        crunchAddress,
        5
      );
    await waitForConfirmation(
      tx1,
      (program.provider as AnchorProvider).connection
    );
    log.info("payoutCheckpointTransfer:: tx1", tx1);
    const checkpointAccountWithAddress =
      await crunchAccountService.getCurrentPayoutCheckpoint(crunchAddress);
    const checkpoint = checkpointAccountWithAddress.account;
    expect(checkpoint.prizes.filter((p) => p.processed).length).toBe(5);
    expect(checkpoint.status.running).not.toBeUndefined();

    const cruncher1 = await crunchAccountService.getCruncher(wallet.publicKey);
    setLevel("silent");
    const model_id_1_address = await crunchAccountService.getModelAddress(
      cruncher1.address,
      "id_1"
    );
    log.info("model_id_address", model_id_1_address.toBase58());
    log.info("checkpoint.prizes", checkpoint.prizes);
    const prices_for_wallet_1 = checkpoint.prizes.filter(
      (p) => p.player.toBase58() === model_id_1_address.toBase58()
    );

    const cruncher2 = await crunchAccountService.getCruncher(wallet2.publicKey);
    const model_id_2_address = await crunchAccountService.getModelAddress(
      cruncher2.address,
      "id_2"
    );

    const prices_for_wallet_2 = checkpoint.prizes.filter(
      (p) => p.player.toBase58() === model_id_2_address.toBase58()
    );

    //half of the prizes are for the first cruncher
    expect(prices_for_wallet_1.length).toBe(5);
    expect(prices_for_wallet_2.length).toBe(5);

    //process another 5 prizes of the 10 in total created, checkpoint should be finished
    const tx2 =
      await crunchServiceWithCoordinatorWallet.payoutCheckpointTransfer(
        crunchAddress,
        5
      );
    log.info("payoutCheckpointTransfer:: tx2", tx2);
    await waitForConfirmation(
      tx2,
      (program.provider as AnchorProvider).connection
    );

    const checkpointAccountWithAddress2 =
      await crunchAccountService.getCurrentPayoutCheckpoint(crunchAddress);
    const checkpoint2 = checkpointAccountWithAddress2.account;
    expect(checkpoint2.prizes.filter((p) => p.processed).length).toBe(10);
    expect(checkpoint2.status.finished).not.toBeUndefined();

    usdcTokenAccount = await getAccount(
      program.provider.connection,
      usdcTokenAccountAddress
    );

    const totalAmountInCheckpointForWallet1 = prices_for_wallet_1.reduce(
      (acc, prize) => acc + Number(prize.prize),
      0
    );

    log.info(
      "payoutCheckpointTransfer:: Amounts involved",
      initialAmount,
      totalAmountInCheckpointForWallet1,
      Number(usdcTokenAccount.amount)
    );

    expect(Number(usdcTokenAccount.amount)).toBe(
      initialAmount + totalAmountInCheckpointForWallet1
    );

    const totalAmountInCheckpointForWallet2 = prices_for_wallet_2.reduce(
      (acc, prize) => acc + Number(prize.prize),
      0
    );

    const usdcTokenAccount2 = await getAccount(
      program.provider.connection,
      usdcTokenAccountAddress2
    );

    //this is a new token account, so there was no initial amount
    expect(Number(usdcTokenAccount2.amount)).toBe(
      totalAmountInCheckpointForWallet2
    );

    setLevel("silent");
  });

  it("errors when ended with wrong authority", async () => {
    await expect(
      async () =>
        await crunchServiceWithCoordinatorHackerWallet.endCrunch(crunchAddress)
    ).rejects.toThrow("OnlyAdminCanEndTheCrunch");
  });

  it("ends a crunch", async () => {
    const tx =
      await crunchServiceWithCoordinatorWallet.endCrunch(crunchAddress);
    log.info("ended crunch", tx);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    expect(crunch.state.ended).not.toBeUndefined();
  });

  xit("payouts the prices for a checkpoint again, should fail", async () => {});

  it("distributes the margins for a crunch with the wrong coordinator, it fails", async () => {
    await expect(
      async () =>
        await crunchServiceWithCoordinatorHackerWallet.payoutMargin(
          crunchAddress,
          AUTHORITY_KEYPAIR
        )
    ).rejects.toThrow("OnlyAdminCanPayoutMargin");
  });

  it("distributes the margins for a crunch", async () => {
    const config = await crunchAccountService.getCoordinatorConfig();

    const tx = await crunchServiceWithAuthorityWallet.payoutMargin(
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
      (config.burnMarginPercentage * Number(crunch.payoutAmount)) / 100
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
      (config.foundationMarginPercentage * Number(crunch.payoutAmount)) / 100
    );
  });

  it("test getCheckpointsForStakingRewardProcessing", async () => {
    const allCheckpoints = await crunchServiceWithCoordinatorWallet
      .getProgram()
      .account.payoutCheckpoint.all();
    expect(allCheckpoints.length).toBe(3);
    expect(allCheckpoints[0].account.status.finished).not.toBeUndefined();
    const checkpoints =
      await crunchServiceWithCoordinatorWallet.getCheckpointsForStakingRewardProcessing(
        10
      );
    expect(checkpoints.length).toBe(3);
    expect(checkpoints[0].status.finished).not.toBeUndefined();
  });
});
