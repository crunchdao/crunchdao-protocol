/* eslint-disable @typescript-eslint/no-require-imports */
import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { Account, ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";

import {
  getAccount,
  getAssociatedTokenAddressSync,
  getOrCreateAssociatedTokenAccount,
  TokenAccountNotFoundError,
} from "@solana/spl-token/";

import log, { setLevel } from "../lib/utils/logging";

import { Coordinator } from "../target/types/coordinator";

setLevel("silent");

import { requestAirdrop } from "../app/utils/utils";
import { waitForConfirmation, usdcInLowestDenomination } from "../lib/utils/utils";

import {
  AUTHORITY_KEYPAIR,
  COORDINATOR_HACKER_KEYPAIR,
  COORDINATOR_KEYPAIR_FOR_STAKING as COORDINATOR_KEYPAIR_FOR_CRUNCH,
  USDC_TOKEN,
  USER_KEYPAIR,
  USER_HACKER_UNREGISTERED_KEYPAIR,
  USER_PUBKEY,
} from "../app/constants_localnet";

import { CrunchServiceWithContext, CrunchService } from "../lib/services/crunch.service";

import {
  approveCoordinator,
  registerCoordinator,
  getCoordinator,
  getCoordinatorAddress,
} from "../lib/services/coordinator.service";
import { CrunchAccountService } from "../lib/services/crunch.account.service";

import { signModel } from "../lib/services/model.sign";
import { createRemoteSigner } from "../lib/services/transaction.remote.sign";

import { getLastPrizeTimestamp, getPrizes, setupProgram, signRemotePayer } from "./spec.utils";
import { loadKeypair } from "../app/utils/keys";
import {
  cruncherDataFromService,
  payoutCheckpointTransferForPriceIndex,
} from "./crunch.spec.helpers";
import {
  CruncherService,
  CruncherServiceDoesNotExistError,
  CruncherServiceWithContext,
} from "../lib/services/cruncher.service";

export const USER_WITHTOKENACCOUNTS_KEYPAIR = loadKeypair(
  "./accounts/user-without_atas-keypair.json"
);

const MODEL_SIGNER_KEYPAIR = loadKeypair("./accounts/api-data-signer-keypair.json");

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
  const crunchName2 = `${crunchName}_2`;
  const DEPOSIT_AMOUNT = 5_000;
  const DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION = DEPOSIT_AMOUNT * 10 ** 6;
  const CRUNCHER_NAME = "boris";

  let crunchAddress: PublicKey;
  let crunchAddress2: PublicKey;
  let crunchServiceWithCoordinatorWallet: CrunchService;
  let crunchServiceWithCoordinatorHackerWallet: CrunchService;
  let crunchServiceWithAuthorityWallet: CrunchService;
  let cruncherServiceWithUserWithoutTokenAccountsWallet: CruncherService;
  let cruncherServiceWithUserUnregisteredWallet: CruncherService;

  let crunchAccountService: CrunchAccountService;
  let programWithUserKeypair: Program<Coordinator>;

  let cruncherServiceWithUserWallet: CruncherService;

  beforeAll(async () => {
    // ***** SETUP COORDINATOR WALLET AND PROGRAM *****
    const coordinatorProgram = await setupProgram(COORDINATOR_KEYPAIR_FOR_CRUNCH);

    log.info("coordinator program", coordinatorProgram.programId.toBase58());

    crunchServiceWithCoordinatorWallet = CrunchServiceWithContext({
      program: coordinatorProgram,
      USDC_TOKEN,
    });

    crunchAccountService = crunchServiceWithCoordinatorWallet.getAccountService();

    const coordinatorWallet = (
      crunchServiceWithCoordinatorWallet.getProgram().provider as AnchorProvider
    ).wallet;

    log.info("coordinator program wallet key", coordinatorWallet.publicKey.toBase58());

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

    //let currentSignRemotePayer = createRemoteSigner("http://localhost:3000");
    let currentSignRemotePayer = signRemotePayer;
    //SETUP USER PROGRAM
    programWithUserKeypair = await setupProgram(USER_KEYPAIR);
    cruncherServiceWithUserWallet = CruncherServiceWithContext({
      program: programWithUserKeypair,
      CRUNCH_FEE_RELAYER_WALLET: AUTHORITY_KEYPAIR.publicKey,
      remoteSigner: currentSignRemotePayer,
    });

    //SETUP USER WITHOUT TOKENACCOUNTS PROGRAM
    cruncherServiceWithUserWithoutTokenAccountsWallet = CruncherServiceWithContext({
      program: await setupProgram(USER_WITHTOKENACCOUNTS_KEYPAIR),
      CRUNCH_FEE_RELAYER_WALLET: AUTHORITY_KEYPAIR.publicKey,
      remoteSigner: currentSignRemotePayer,
    });

    //SETUP UNREGISTERED USER
    cruncherServiceWithUserUnregisteredWallet = CruncherServiceWithContext({
      program: await setupProgram(USER_HACKER_UNREGISTERED_KEYPAIR),
      CRUNCH_FEE_RELAYER_WALLET: AUTHORITY_KEYPAIR.publicKey,
      remoteSigner: currentSignRemotePayer,
    });

    // ***** SETUP CONNECTION *****

    const connection = crunchServiceWithCoordinatorWallet.getProgram().provider.connection;

    await requestAirdrop(connection, COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey, 1);

    //only this user needs to have some sol, otherwise cannot create a TokenAccount
    await requestAirdrop(connection, USER_HACKER_UNREGISTERED_KEYPAIR.publicKey, 1);

    await requestAirdrop(connection, COORDINATOR_HACKER_KEYPAIR.publicKey, 1);

    log.info(
      "KEYPAIRS:: authority, coordinator, cruncher",
      authorityWallet.publicKey.toBase58(),
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey.toBase58(),
      USER_KEYPAIR.publicKey.toBase58()
    );
    const coordinatorKey = COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey;
    const coordinatorAddress = crunchAccountService.getCoordinatorAddress(coordinatorKey);
    crunchAddress = await crunchAccountService.getCrunchAddress(coordinatorAddress, crunchName);
    crunchAddress2 = await crunchAccountService.getCrunchAddress(coordinatorAddress, crunchName2);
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
      coordinator.owner.toBase58()
    );
    expect(coordinator.name).toBe("coordinator for crunch spec");
  });

  it("and then fails to create a crunch because the coordinator is not approved", async () => {
    await expect(
      async () =>
        await crunchServiceWithCoordinatorWallet.createCrunch({
          name: crunchName,
          payoutAmount: usdcInLowestDenomination(100),
          maxModelsPerCruncher: 2,
        })
    ).rejects.toThrow("OnlyApprovedCoordinatorsAllowed");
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
    ).rejects.toThrow("OnlyAdminCanManageCoordinator");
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

    const payoutAmount = 100;
    const crunch = await crunchServiceWithCoordinatorWallet.createCrunch({
      name: crunchName,
      payoutAmount,
      maxModelsPerCruncher: 2,
    });

    expect(crunch.name).toBe(crunchName);
    expect(crunch.state.created).not.toBeNull();

    const crunch2 = await crunchServiceWithCoordinatorWallet.createCrunch({
      name: crunchName2,
      payoutAmount,
      maxModelsPerCruncher: 2,
    });

    expect(crunch2.name).toBe(`${crunchName}_2`);
    expect(crunch2.state.created).not.toBeNull();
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
        await cruncherServiceWithUserWallet.addModel(
          crunchAddress,
          "id1",
          signatureResponse.signature,
          {
            submissionId: "submission1",
            resourceId: "resource1",
            hardwareType: "GPU",
            desiredState: "START",
          }
        )
    ).rejects.toThrow("AccountNotInitialized");
  });

  it("create crunchers", async () => {
    setLevel("silent");
    await cruncherServiceWithUserWallet.createCruncher(CRUNCHER_NAME);

    const program = cruncherServiceWithUserWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;

    const cruncher = await crunchAccountService.getCruncher(wallet.publicKey);
    expect(cruncher.account.name).toBe(CRUNCHER_NAME);

    await cruncherServiceWithUserWithoutTokenAccountsWallet.createCruncher(
      CRUNCHER_NAME + " without atas"
    );

    await cruncherServiceWithUserUnregisteredWallet.createCruncher(CRUNCHER_NAME + " unregistered");
    setLevel("silent");
  });

  it("ends a crunch before is is started, should fail", async () => {
    await expect(
      async () => await crunchServiceWithCoordinatorWallet.endCrunch(crunchName)
    ).rejects.toThrow("InvalidCrunchStateToEnd");
  });

  it("starts a crunch before the deposit is made, should fail", async () => {
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    log.info("crunch start", crunch, crunch.payoutAmount);

    await expect(
      async () => await crunchServiceWithCoordinatorWallet.startCrunch(crunchName)
    ).rejects.toThrow("RewardVaultInsufficientFunds");
  });

  it("deposits usdc into the crunch", async () => {
    const usdcTokenAccountAddress = await getAssociatedTokenAddressSync(
      USDC_TOKEN,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey,
      false
    );

    const program = crunchServiceWithCoordinatorWallet.getProgram();

    const usdcTokenAccount = await getAccount(program.provider.connection, usdcTokenAccountAddress);
    expect(Number(usdcTokenAccount.amount)).toBe(1001000000000);

    log.info("usdc token depositing", crunchName, DEPOSIT_AMOUNT);
    const tx = await crunchServiceWithCoordinatorWallet.depositRewardUsdc(
      crunchAddress,
      DEPOSIT_AMOUNT
    );
    await waitForConfirmation(tx, (program.provider as AnchorProvider).connection);
    log.info("deposited usdc", tx);

    log.info("usdc token account balance", usdcTokenAccount);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const vaultAccount = await getAccount(program.provider.connection, crunch.rewardVault);
    expect(Number(vaultAccount.amount)).toBe(DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION);

    //crunch 2
    const tx2 = await crunchServiceWithCoordinatorWallet.depositRewardUsdc(
      crunchAddress2,
      DEPOSIT_AMOUNT
    );
    await waitForConfirmation(tx2, (program.provider as AnchorProvider).connection);
  });

  it("errors when started without wrong authority", async () => {
    //this errors because you cannot start the crunch, because the crunch is attached to the coordiantor
    //the crunch cannot be found, the exact error depends on the account resolution so not specifying an error
    await expect(
      async () => await crunchServiceWithCoordinatorHackerWallet.startCrunch(crunchName)
    ).rejects.toThrow();
  });

  it("registers a cruncher before the crunch is started, should fail", async () => {
    await expect(
      async () =>
        await cruncherServiceWithUserWallet.registerCruncher(
          crunchAddress2,
          "cruncher for crunch spec"
        )
    ).rejects.toThrow("CrunchMustBeStarted");
  });

  it("starts a crunch after the deposit is made", async () => {
    const startTx = await crunchServiceWithCoordinatorWallet.startCrunch(crunchName);
    log.info("started crunch in transaction", startTx);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    log.info("started crunch", crunch, crunch.state.started);
    log.info("started crunch state", crunch.state.started);
    expect(crunch.state.started).not.toBeUndefined();

    const checkpoint = await crunchAccountService.getCurrentPayoutCheckpoint(crunchAddress);
    expect(checkpoint.account.status.finished).not.toBeUndefined();

    await crunchServiceWithCoordinatorWallet.startCrunch(crunchName2);
  });

  it("fails to add a model by a direct call to the program because the cruncher is not registered", async () => {
    const cruncherAddress = crunchAccountService.getCruncherAddress(USER_PUBKEY);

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
        await cruncherServiceWithUserWallet.useCrunchFeeRelayerWallet(
          await programWithUserKeypair.methods
            .addModel(
              "id1",
              signatureResponse.signature,
              "submission1",
              "resource1",
              "GPU",
              "START",
              Buffer.from([])
            )
            .accounts({
              crunch: crunchAddress,
              payer: AUTHORITY_KEYPAIR.publicKey,
            })
            .transaction()
        )
    ).rejects.toThrow("CruncherNotRegisteredForCrunch");
  });

  it("adds a models by a cruncher that is not registered yet, should fail", async () => {
    const wallet = (cruncherServiceWithUserWallet.getProgram().provider as anchor.AnchorProvider)
      .wallet;

    const cruncherAddress = await crunchAccountService.getCruncherAddress(wallet.publicKey);

    const signatureResponse = signModelWithApiDataSigner(
      cruncherAddress,
      "submission1",
      "resource1",
      Date.now()
    );

    await expect(
      async () =>
        await cruncherServiceWithUserWallet.addModel(
          crunchAddress,
          "id1",
          signatureResponse.signature,
          {
            submissionId: "submission1",
            resourceId: "resource1",
            hardwareType: "GPU",
            desiredState: "START",
          }
        )
    ).rejects.toThrow("CruncherNotRegisteredForCrunch");
  });

  it("registers a cruncher", async () => {
    const program = cruncherServiceWithUserWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;

    const tx = await cruncherServiceWithUserWallet.registerCruncher(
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

    await cruncherServiceWithUserWithoutTokenAccountsWallet.registerCruncher(
      crunchAddress,
      "cruncher without atas"
    );

    await cruncherServiceWithUserWithoutTokenAccountsWallet.registerCruncher(
      crunchAddress2,
      "cruncher without atas"
    );

    await cruncherServiceWithUserWallet.registerCruncher(crunchAddress2, "cruncher");
  });

  it("adds a models by a cruncher that is registered for the crunch", async () => {
    const program = cruncherServiceWithUserWallet.getProgram();
    const models = await program.account.model.all();
    log.info("models", models);
    expect(models.length).toBe(0);

    const cruncherData = await cruncherDataFromService(cruncherServiceWithUserWallet);

    const signatureResponse = signModelWithApiDataSigner(
      cruncherData.cruncherAddress,
      "submission1",
      "resource1",
      Date.now()
    );

    log.info("adding model 1");
    const model_id_1 = "id_1";
    const metadata = {
      test: "test",
    };
    const addModel1tx = await cruncherServiceWithUserWallet.addModel(
      crunchAddress,
      model_id_1,
      signatureResponse.signature,
      {
        submissionId: "submission1",
        resourceId: "resource1",
        hardwareType: "GPU",
        desiredState: "START",
        metadata,
      }
    );
    log.info("added model 1", addModel1tx);
    const model_1 = await crunchAccountService.getModel(cruncherData.cruncherAddress, model_id_1);
    log.info("model_1 is", model_1);
    const metadataString = model_1.account.metadata?.toString();
    expect(JSON.parse(metadataString)).toEqual(metadata);

    let crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);
    expect(crunchModels.account.models.length).toBe(1);
    expect(crunchModels.account.models[0].modelKey.toBase58()).toBe(model_1.address.toBase58());

    expect(
      async () =>
        await cruncherServiceWithUserWallet.getCruncherModels(
          (crunchServiceWithCoordinatorHackerWallet.getProgram().provider as AnchorProvider).wallet
            .publicKey,
          crunchAddress
        )
    ).rejects.toThrow(CruncherServiceDoesNotExistError);

    const model_id_2 = "id_2";
    log.info("adding model 2", addModel1tx);
    const cruncherWithTokenAccountData = await cruncherDataFromService(
      cruncherServiceWithUserWithoutTokenAccountsWallet
    );

    const signatureResponse2 = signModelWithApiDataSigner(
      cruncherWithTokenAccountData.cruncherAddress,
      "submission1",
      "resource1",
      Date.now()
    );

    await cruncherServiceWithUserWithoutTokenAccountsWallet.addModel(
      crunchAddress,
      model_id_2,
      signatureResponse2.signature,
      {
        submissionId: "submission1",
        resourceId: "resource1",
        hardwareType: "GPU",
        desiredState: "START",
      }
    );
    log.info("added model 2", addModel1tx);

    const model_2 = await crunchAccountService.getModel(
      cruncherWithTokenAccountData.cruncherAddress,
      model_id_2
    );
    log.info("model_2 is", model_2);

    crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);
    expect(crunchModels.account.models.length).toBe(2);
    expect(crunchModels.account.models[1].modelKey.toBase58()).toBe(model_2.address.toBase58());
  });

  it("updates a model by model_id", async () => {
    const cruncherData = await cruncherDataFromService(cruncherServiceWithUserWallet);

    const model_id_1 = "id_1";
    const model_1 = await crunchAccountService.getModel(cruncherData.cruncherAddress, model_id_1);
    log.info("model_1 is", model_1);
    expect(model_1.account.resourceId).toBe("resource1");

    let crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);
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

    const tx = await cruncherServiceWithUserWallet.updateModel(
      crunchAddress,
      model_id_1,
      signatureResponse2.signature,
      {
        submissionId: null,
        resourceId: "resource2",
        desiredState: "STOP",
        hardwareType: null,
      }
    );
    log.info("udpate model 1", tx);

    const model = await crunchAccountService.getModel(cruncherData.cruncherAddress, model_id_1);
    expect(model.account.resourceId).toBe("resource2");
    expect(model.account.submissionId).toBe("submission1");

    crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);
    activeModel = crunchModels.account.models[0];
    log.info("activeModel after update", activeModel);
    expect(activeModel.desiredState.stop).not.toBeUndefined();
    expect(activeModel.desiredState.start).toBeUndefined();
  });

  it("updates a model by model_id, but the model id passed in is not in crunch2, but was added to crunch1, should fail", async () => {
    const model_id_1 = "id_6";
    //first add a model to the crunch but with a different model_id
    await cruncherServiceWithUserWallet.addModel(crunchAddress2, model_id_1, "signature1", {
      submissionId: "submission1",
      resourceId: "resource2",
      hardwareType: "GPU",
      desiredState: "START",
    });

    const wrong_model_id_1 = "id_1"; //this id is from a different crunch
    await expect(
      async () =>
        await cruncherServiceWithUserWallet.updateModel(
          crunchAddress2,
          wrong_model_id_1,
          "signature1",
          {
            submissionId: null,
            resourceId: "resource2",
            desiredState: "STOP",
            hardwareType: null,
          }
        )
    ).rejects.toThrow("ModelToUpdateNotFound");

    expect(false).toBe(false);
  });

  it("adds a models but the cruncher is already over the max amount of models, should fail", async () => {
    log.warn("adding model 3");

    const program = cruncherServiceWithUserWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;

    const cruncher = await crunchAccountService.getCruncher(wallet.publicKey);
    const signatureResponse = signModelWithApiDataSigner(
      cruncher.address,
      "submission1",
      "resource1",
      Date.now()
    );

    //second model needs to be added for this cruncher
    await cruncherServiceWithUserWallet.addModel(
      crunchAddress,
      "id2",
      signatureResponse.signature,
      {
        submissionId: "submission1",
        resourceId: "resource1",
        hardwareType: "GPU",
        desiredState: "START",
      }
    );

    await expect(
      async () =>
        await cruncherServiceWithUserWallet.addModel(
          crunchAddress,
          "id1",
          signatureResponse.signature,
          {
            submissionId: "submission1",
            resourceId: "resource1",
            hardwareType: "GPU",
            desiredState: "START",
          }
        )
    ).rejects.toThrow("CruncherAlreadyHasMaxModels");
  });

  it("starts a crunch when the crunch state is started, should fail`", async () => {
    await expect(
      async () => await crunchServiceWithCoordinatorWallet.startCrunch(crunchName)
    ).rejects.toThrow("already in use"); //base checkpoint address already in use
  });

  it("errors when withdraws usdc from the reward vault while the crunch is not ended", async () => {
    await expect(
      async () => await crunchServiceWithCoordinatorWallet.drainUsdcFromCrunch(crunchName)
    ).rejects.toThrow("CrunchMarginNotPaidout");
  });

  it("errors when getting a wrong interval for a payout checkpoint", async () => {
    await expect(
      async () =>
        await crunchServiceWithCoordinatorWallet.payoutCheckpointInitialize(crunchName, 2, 1, [])
    ).rejects.toThrow("InvalidCheckpointInterval");
  });

  it("cannot initialize a payout checkpoint if the previous checkpoint is not finished", async () => {
    //make sure not to payout to player id_2 we need that one pristine for later tests
    const prizes = await getPrizes(0, 1, "id_1");
    await crunchServiceWithCoordinatorWallet.payoutCheckpointInitialize(crunchName, 0, 1, prizes);

    await expect(
      async () =>
        await crunchServiceWithCoordinatorWallet.payoutCheckpointInitialize(crunchName, 1, 2, [])
    ).rejects.toThrow("PreviousCheckpointNotFinished");

    //finish the previous checkpoint for the next test
    setLevel("silent");
    await crunchServiceWithCoordinatorWallet.payoutCheckpointTransfer(crunchName, 20);
    setLevel("silent");
  });

  it("initializes a payout checkpoint with the wrong owner/authority", async () => {
    await expect(
      async () =>
        await crunchServiceWithCoordinatorHackerWallet.payoutCheckpointInitialize(
          crunchName,
          0,
          1,
          []
        )
    ).rejects.toThrow("Account does not exist");
  });

  it("initializes a payout checkpoint with too many prizes, should fail", async () => {
    const prizes = await getPrizes(0, 100, null, 16);

    await expect(
      async () =>
        await crunchServiceWithCoordinatorWallet.payoutCheckpointInitialize(
          crunchName,
          0,
          1,
          prizes
        )
    ).rejects.toThrow("TooManyPrizes");
  });

  it("initializes a payout checkpoint", async () => {
    setLevel("silent");
    const lastPrizeTimestamp = await getLastPrizeTimestamp();
    const prizes = await getPrizes(0, lastPrizeTimestamp);
    log.info("prizes initializing payout checkpoint", prizes);
    const totalPrizeAmount = prizes.reduce((acc, prize) => acc + Number(prize.prize), 0);
    log.info("initializing payout checkpoint with prizes", prizes);
    const tx = await crunchServiceWithCoordinatorWallet.payoutCheckpointInitialize(
      crunchName,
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
    expect(totalAmountInCheckpoint).toBe(usdcInLowestDenomination(totalPrizeAmount));
    setLevel("silent");
  });

  it("transfers a payout checkpoint with the wrong owner/authority, should fail", async () => {
    await expect(
      async () =>
        await crunchServiceWithCoordinatorHackerWallet.payoutCheckpointTransfer(crunchName, 5)
    ).rejects.toThrow("Account does not exist");
  });

  it("tries to transfer a payout to the wrong cruncher, should fail", async () => {
    //create a usdc token account for the cruncher hacker
    setLevel("silent");
    log.info("creating for hacker", USER_HACKER_UNREGISTERED_KEYPAIR.publicKey.toBase58());
    let tokenAccount: Account;
    try {
      tokenAccount = await getOrCreateAssociatedTokenAccount(
        cruncherServiceWithUserUnregisteredWallet.getProgram().provider.connection,
        USER_HACKER_UNREGISTERED_KEYPAIR,
        USDC_TOKEN,
        USER_HACKER_UNREGISTERED_KEYPAIR.publicKey,
        false
      );

      log.info("created usdc token account for cruncher hacker", tokenAccount.address.toBase58());
    } catch (e) {
      if (e instanceof TokenAccountNotFoundError) {
        log.error("token account not found");
      }
      throw e;
    }

    //test with the wrong cruncher address
    const cruncherAddress = await crunchAccountService.getCruncherAddress(
      USER_HACKER_UNREGISTERED_KEYPAIR.publicKey
    );
    await expect(
      async () =>
        await payoutCheckpointTransferForPriceIndex(
          crunchName,
          crunchServiceWithCoordinatorWallet,
          2,
          USER_HACKER_UNREGISTERED_KEYPAIR.publicKey,
          tokenAccount,
          cruncherAddress
        )
    ).rejects.toThrow("AccountNotInitialized");

    //test with the wrong wallet address

    await expect(
      async () =>
        await payoutCheckpointTransferForPriceIndex(
          crunchName,
          crunchServiceWithCoordinatorWallet,
          2,
          USER_HACKER_UNREGISTERED_KEYPAIR.publicKey,
          tokenAccount
        )
    ).rejects.toThrow("InvalidWalletOwner");

    setLevel("silent");
  });

  it("transfers a payout checkpoint", async () => {
    //there is one the one user in the crunch, get the associated token account

    const PAYOUT_BATCH_SIZE = 5;

    const program = cruncherServiceWithUserWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;
    const usdcTokenAccountAddress = await getAssociatedTokenAddressSync(
      USDC_TOKEN,
      wallet.publicKey,
      false
    );
    console.log("usdcTokenAccountAddress of user", usdcTokenAccountAddress.toBase58());
    let usdcTokenAccount = await getAccount(program.provider.connection, usdcTokenAccountAddress);
    const initialAmount = Number(usdcTokenAccount.amount);

    const wallet2 = (
      cruncherServiceWithUserWithoutTokenAccountsWallet.getProgram().provider as AnchorProvider
    ).wallet;

    const usdcTokenAccountAddress2 = await getAssociatedTokenAddressSync(
      USDC_TOKEN,
      wallet2.publicKey,
      false
    );

    log.info("usdcTokenAccountAddress2", usdcTokenAccountAddress2.toBase58());

    //transfers a payout checkpoint with the wrong owner/authority, should fail
    console.log("usdcTokenAccountAddress of user2", usdcTokenAccountAddress2.toBase58());

    await expect(
      async () => await getAccount(program.provider.connection, usdcTokenAccountAddress2)
    ).rejects.toThrow();

    //process 5 prizes of the 10 in total created
    const tx1 = await crunchServiceWithCoordinatorWallet.payoutCheckpointTransfer(
      crunchName,
      PAYOUT_BATCH_SIZE
    );
    await waitForConfirmation(tx1, (program.provider as AnchorProvider).connection);

    log.info("payoutCheckpointTransfer:: tx1", tx1);
    const checkpointAccountWithAddress =
      await crunchAccountService.getCurrentPayoutCheckpoint(crunchAddress);
    const checkpoint = checkpointAccountWithAddress.account;
    expect(checkpoint.prizes.filter((p) => p.processed).length).toBe(PAYOUT_BATCH_SIZE);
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
      (p) => p.model.toBase58() === model_id_1_address.toBase58()
    );

    const cruncher2 = await crunchAccountService.getCruncher(wallet2.publicKey);
    const model_id_2_address = await crunchAccountService.getModelAddress(
      cruncher2.address,
      "id_2"
    );

    const prices_for_wallet_2 = checkpoint.prizes.filter(
      (p) => p.model.toBase58() === model_id_2_address.toBase58()
    );

    //half of the prizes are for the first cruncher
    expect(prices_for_wallet_1.length).toBe(PAYOUT_BATCH_SIZE);
    expect(prices_for_wallet_2.length).toBe(PAYOUT_BATCH_SIZE);

    //run some tests while the checkpoint is running
    //should be the first price index, because there the owner of the model is the same as the cruncher
    //and is the same as the wallet ATA owner, other index generated error
    await run_tests_for_running_checkpoint(0);

    //process another 5 prizes of the 10 in total created, checkpoint should be finished
    const tx2 = await crunchServiceWithCoordinatorWallet.payoutCheckpointTransfer(crunchName, 5);
    log.info("payoutCheckpointTransfer:: tx2", tx2);
    await waitForConfirmation(tx2, (program.provider as AnchorProvider).connection);

    const checkpointAccountWithAddress2 =
      await crunchAccountService.getCurrentPayoutCheckpoint(crunchAddress);
    const checkpoint2 = checkpointAccountWithAddress2.account;
    expect(checkpoint2.prizes.filter((p) => p.processed).length).toBe(10);
    expect(checkpoint2.status.finished).not.toBeUndefined();

    usdcTokenAccount = await getAccount(program.provider.connection, usdcTokenAccountAddress);

    setLevel("silent");

    for (const prize of prices_for_wallet_1) {
      log.info("prize_per_payout", Number(prize.prize));
    }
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

    expect(Number(usdcTokenAccount.amount)).toBe(initialAmount + totalAmountInCheckpointForWallet1);

    const totalAmountInCheckpointForWallet2 = prices_for_wallet_2.reduce(
      (acc, prize) => acc + Number(prize.prize),
      0
    );

    const usdcTokenAccount2 = await getAccount(
      program.provider.connection,
      usdcTokenAccountAddress2
    );

    //this is a new token account, so there was no initial amount
    expect(Number(usdcTokenAccount2.amount)).toBe(totalAmountInCheckpointForWallet2);

    setLevel("silent");
  });

  const get_token_account_for_user = async () => {
    const tokenAccountAddress = await getAssociatedTokenAddressSync(
      USDC_TOKEN,
      USER_KEYPAIR.publicKey,
      false
    );

    return await getAccount(
      cruncherServiceWithUserWallet.getProgram().provider.connection,
      tokenAccountAddress
    );
  };

  const run_tests_for_running_checkpoint = async (prize_index_to_test: number) => {
    const tokenAccount = await get_token_account_for_user();

    await expect(
      async () =>
        await payoutCheckpointTransferForPriceIndex(
          crunchName,
          crunchServiceWithCoordinatorWallet,
          prize_index_to_test,
          USER_KEYPAIR.publicKey,
          tokenAccount
        )
    ).rejects.toThrow("PrizeAlreadyProcessed");

    setLevel("silent");
    await expect(
      async () =>
        await payoutCheckpointTransferForPriceIndex(
          crunchName,
          crunchServiceWithCoordinatorWallet,
          prize_index_to_test,
          USER_KEYPAIR.publicKey,
          tokenAccount,
          null,
          null,
          100
        )
    ).rejects.toThrow("InvalidPriceIndex");

    await expect(
      async () =>
        await payoutCheckpointTransferForPriceIndex(
          crunchName,
          crunchServiceWithCoordinatorWallet,
          7, //open prize to transfer
          USER_KEYPAIR.publicKey,
          tokenAccount,
          null,
          true,
          null
        )
    ).rejects.toThrow("InvalidModelId");
    setLevel("silent");
  };

  it("errors when transferring a payout checkpoint that is already processed, should fail", async () => {
    const tokenAccount = await get_token_account_for_user();
    await expect(
      async () =>
        await payoutCheckpointTransferForPriceIndex(
          crunchName,
          crunchServiceWithCoordinatorWallet,
          0,
          USER_KEYPAIR.publicKey,
          tokenAccount
        )
    ).rejects.toThrow("InvalidCheckpointStatus");
  });

  it("errors when ended with wrong authority", async () => {
    await expect(
      async () => await crunchServiceWithCoordinatorHackerWallet.endCrunch(crunchName)
    ).rejects.toThrow("AccountNotInitialized");
  });

  it("distributes the margins for a crunch before it is ended, it fails", async () => {
    await expect(
      async () => await crunchServiceWithCoordinatorHackerWallet.payoutMargin(crunchName)
    ).rejects.toThrow("Unresolved accounts");
  });

  it("ends a crunch", async () => {
    //make sure autority wallets are there
    const program = crunchServiceWithCoordinatorWallet.getProgram();
    const config = await crunchAccountService.getCoordinatorConfig();
    await getOrCreateAssociatedTokenAccount(
      program.provider.connection,
      AUTHORITY_KEYPAIR,
      USDC_TOKEN,
      config.foundationWallet,
      false,
      undefined,
      undefined,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );

    await getOrCreateAssociatedTokenAccount(
      program.provider.connection,
      AUTHORITY_KEYPAIR,
      USDC_TOKEN,
      config.burnWallet,
      false,
      undefined,
      undefined,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );

    const tx = await crunchServiceWithCoordinatorWallet.endCrunch(crunchName);
    log.info("ended crunch", tx);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    expect(crunch.state.marginPaidout).not.toBeUndefined();
  });

  xit("payouts the prices for a checkpoint again, should fail", async () => {});

  it("distributes the margins for a crunch with the wrong coordinator, it fails", async () => {
    await expect(
      async () => await crunchServiceWithCoordinatorHackerWallet.payoutMargin(crunchName)
    ).rejects.toThrow("Unresolved accounts");
  });

  it("crunch ended check the margin distribution for a crunch", async () => {
    const config = await crunchAccountService.getCoordinatorConfig();

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    log.info("fetching burn wallet token account for", config.burnWallet.toBase58());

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

    log.info("fetching foundation wallet token account for", config.foundationWallet.toBase58());

    const foundationWalletTokenAccountAddress = await getAssociatedTokenAddressSync(
      USDC_TOKEN,
      config.foundationWallet,
      false
    );

    const foundationWalletTokenAccount = await getAccount(
      (crunchServiceWithCoordinatorWallet.getProgram().provider as AnchorProvider).connection,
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

  it("draining the usdc from the reward vault with the wrong coordinator, it fails", async () => {
    await getOrCreateAssociatedTokenAccount(
      crunchServiceWithCoordinatorHackerWallet.getProgram().provider.connection,
      COORDINATOR_HACKER_KEYPAIR,
      USDC_TOKEN,
      COORDINATOR_HACKER_KEYPAIR.publicKey,
      false
    );
    await expect(
      async () => await crunchServiceWithCoordinatorHackerWallet.drainUsdcFromCrunch(crunchName)
    ).rejects.toThrow("Account does not exist");
  });

  it("draining the usdc from the reward vault set the reward vault to 0", async () => {
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const connection = crunchServiceWithCoordinatorWallet.getProgram().provider.connection;

    let vaultATA = await getAccount(connection, crunch.rewardVault);
    expect(Number(vaultATA.amount)).toBeGreaterThan(0);

    const tx = await crunchServiceWithCoordinatorWallet.drainUsdcFromCrunch(crunchName);

    vaultATA = await getAccount(connection, crunch.rewardVault);
    expect(Number(vaultATA.amount)).toBe(0);
  });

  it("test getCheckpointsForStakingRewardProcessing", async () => {
    const allCheckpoints = await crunchServiceWithCoordinatorWallet
      .getProgram()
      .account.payoutCheckpoint.all();
    expect(allCheckpoints.length).toBe(4);
    expect(allCheckpoints[0].account.status.finished).not.toBeUndefined();
    const checkpoints =
      await crunchServiceWithCoordinatorWallet.getCheckpointsForStakingRewardProcessing(10);
    expect(checkpoints.length).toBe(4);
    expect(checkpoints[0].status.finished).not.toBeUndefined();
  });
});
