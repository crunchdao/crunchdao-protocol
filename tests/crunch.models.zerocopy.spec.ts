import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { PublicKey, Transaction } from "@solana/web3.js";
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import {
  getAccount,
  getAssociatedTokenAddressSync,
  getOrCreateAssociatedTokenAccount,
} from "@solana/spl-token/";
import { Coordinator, CoordinatorPool, Staking, StakingIDL } from "@crunchdao/programs";
import {
  CrunchServiceWithContext,
  CrunchService,
  CrunchAccountService,
  approveCoordinator,
  registerCoordinator,
  getCoordinator,
  getCoordinatorAddress,
  requestAirdrop,
  log,
  setLevel,
} from "@crunchdao/sdk";
import { signModel } from "@crunchdao/sdk/model-sign";
import { loadKeypair } from "@crunchdao/shared-cli";
import {
  CruncherService,
  CruncherServiceWithContext,
  getPriorityFeeMedian,
  waitForConfirmation,
} from "@crunchdao/sdk";
import { cruncherDataFromService } from "./crunch.spec.helpers";
import {
  getPrizes,
  setupCoordinatorPoolProgram,
  setupProgram,
  signRemotePayer,
} from "./spec.utils";
import {
  initializeSeasons,
  initializeTestAccounts,
  preparePoolForCoordinator,
} from "./spec.accounts.initialize";

export const USER_WITHTOKENACCOUNTS_KEYPAIR = loadKeypair(
  "./accounts/user-without_atas-keypair.json"
);

setLevel("silent");

const MODEL_SIGNER_KEYPAIR = loadKeypair("./accounts/api-data-signer-keypair.json");
const USER_KEYPAIR = loadKeypair("./accounts/user.json");
const COORDINATOR_KEYPAIR_FOR_CRUNCH = loadKeypair("./accounts/staking_coordinator.json");
const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
const FOUNDATION_KEYPAIR = loadKeypair("./accounts/foundation_wallet.json");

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

describe("Crunch with zero copy crunch models", () => {
  const crunchName = "zero-copy-active-models";
  const DEPOSIT_AMOUNT = 20_000;
  const DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION = DEPOSIT_AMOUNT * 10 ** 6;

  const CRUNCHER_NAME = "boris";

  let crunchAddress: PublicKey;
  let crunchServiceWithCoordinatorWallet: CrunchService;
  let crunchServiceWithAuthorityWallet: CrunchService;
  let cruncherServiceWithUserWallet: CruncherService;

  let crunchAccountService: CrunchAccountService;
  let programWithUserKeypair: Program<Coordinator>;

  let stakingProgram: Program<Staking>;
  let coordinatorPoolProgram: Program<CoordinatorPool>; // For season operations

  beforeAll(async () => {
    // ***** SETUP COORDINATOR WALLET AND PROGRAM *****
    const coordinatorProgram = await setupProgram(COORDINATOR_KEYPAIR_FOR_CRUNCH);

    log.info("coordinator program", coordinatorProgram.programId.toBase58());

    crunchServiceWithCoordinatorWallet = CrunchServiceWithContext({
      program: coordinatorProgram,
    });

    crunchAccountService = crunchServiceWithCoordinatorWallet.getAccountService();

    const coordinatorWallet = (
      crunchServiceWithCoordinatorWallet.getProgram().provider as AnchorProvider
    ).wallet;

    log.info("coordinator program wallet key", coordinatorWallet.publicKey.toBase58());

    // ***** SETUP AUTHORITY WALLET AND PROGRAM *****

    crunchServiceWithAuthorityWallet = CrunchServiceWithContext({
      program: await setupProgram(AUTHORITY_KEYPAIR),
    });

    //let currentSignRemotePayer = createRemoteSigner("http://localhost:3000");
    let currentSignRemotePayer = signRemotePayer;

    const getPriorityFee = getPriorityFeeMedian;

    //SETUP USER PROGRAM
    programWithUserKeypair = await setupProgram(USER_KEYPAIR);
    cruncherServiceWithUserWallet = CruncherServiceWithContext({
      program: programWithUserKeypair,
      CRUNCH_FEE_RELAYER_WALLET: AUTHORITY_KEYPAIR.publicKey,
      remoteSigner: currentSignRemotePayer,
      getPriorityFee: getPriorityFee,
    });

    const connection = crunchServiceWithCoordinatorWallet.getProgram().provider.connection;

    await requestAirdrop(connection, AUTHORITY_KEYPAIR.publicKey, 100);

    //needs a lot of sol to fund the coordinator pool account
    await requestAirdrop(connection, COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey, 100);

    crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    //setup the ATAs for foundation and burn wallets
    const program = crunchServiceWithCoordinatorWallet.getProgram();
    const config = await crunchAccountService.getCoordinatorConfig();
    await getOrCreateAssociatedTokenAccount(
      program.provider.connection,
      AUTHORITY_KEYPAIR,
      config.usdcMint,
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
      config.usdcMint,
      config.burnWallet,
      false,
      undefined,
      undefined,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );

    const provider = program.provider as AnchorProvider;
    stakingProgram = new Program<Staking>(StakingIDL, provider);

    coordinatorPoolProgram = await setupCoordinatorPoolProgram(COORDINATOR_KEYPAIR_FOR_CRUNCH);

    await initializeTestAccounts({
      stakingProgram,
      poolProgram: coordinatorPoolProgram,
      provider,
      initializeStaking: true,
      initializePool: true,
      initializeSeasons: false,
    });

    const stakingAdminPoolProgram = await setupCoordinatorPoolProgram(FOUNDATION_KEYPAIR);
    await initializeSeasons(stakingAdminPoolProgram);
  });

  it("creates a registered coordinator", async () => {
    const coordinatorTx = await registerCoordinator(
      crunchServiceWithCoordinatorWallet.getProgram(),
      "coordinator for crunch spec"
    );
    log.info("coordinator transaction", coordinatorTx);

    const coordinator = await getCoordinator(
      crunchServiceWithAuthorityWallet.getProgram(),
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );

    const coordinatorAddress = getCoordinatorAddress(COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey);
    log.info(
      "coordinator registered",
      coordinatorAddress.toBase58(),
      coordinator.name,
      coordinator.owner.toBase58()
    );
    expect(coordinator.name).toBe("coordinator for crunch spec");
  });

  it("will approve a coordinator registration with the correct authority", async () => {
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
  });

  it("will register the coordinator in the coordinator pool and stake enough to pass the min self stake requirement", async () => {
    await preparePoolForCoordinator(COORDINATOR_KEYPAIR_FOR_CRUNCH);
  });

  it("creates a crunch with state created after approval", async () => {
    const payoutAmount = 100;
    const instruction = await crunchServiceWithCoordinatorWallet.createCrunchInstruction(
      {
        name: crunchName,
        payoutAmount,
        maxModelsPerCruncher: 1,
      },
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    const tx = new Transaction().add(instruction);
    await crunchServiceWithCoordinatorWallet.getProgram().provider.sendAndConfirm(tx);
  });

  it("create crunchers", async () => {
    await cruncherServiceWithUserWallet.createCruncher(CRUNCHER_NAME);
  });

  it("deposits usdc into the crunch", async () => {
    const config = await crunchAccountService.getCoordinatorConfig();
    const usdcTokenAccountAddress = await getAssociatedTokenAddressSync(
      config.usdcMint,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey,
      false
    );

    const program = crunchServiceWithCoordinatorWallet.getProgram();

    const usdcTokenAccount = await getAccount(program.provider.connection, usdcTokenAccountAddress);
    expect(Number(usdcTokenAccount.amount)).toBe(1001000000000);

    log.info("usdc token depositing", crunchName, DEPOSIT_AMOUNT);

    const instruction = await crunchServiceWithCoordinatorWallet.depositRewardUsdcInstruction(
      crunchAddress,
      DEPOSIT_AMOUNT,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    const tx = new Transaction().add(instruction);
    const txSignature = await crunchServiceWithCoordinatorWallet
      .getProgram()
      .provider.sendAndConfirm(tx);

    await waitForConfirmation(txSignature, (program.provider as AnchorProvider).connection);
    log.info("deposited usdc", txSignature);
    log.info("usdc token account balance", usdcTokenAccount);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const vaultAccount = await getAccount(program.provider.connection, crunch.rewardVault);
    expect(Number(vaultAccount.amount)).toBe(DEPOSIT_AMOUNT_IN_LOWEST_DENOMINATION);
  });

  it("starts a crunch after the deposit is made", async () => {
    const [startInstructions, partialSigners] =
      await crunchServiceWithCoordinatorWallet.startCrunchInstruction(
        crunchName,
        COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey,
        {
          useZeroCopyCrunchModels: true,
        }
      );
    const startTx = new Transaction().add(...startInstructions);
    const provider = crunchServiceWithCoordinatorWallet.getProgram().provider;
    const connection = provider.connection;
    const blockhash = await connection.getLatestBlockhash();
    startTx.recentBlockhash = blockhash.blockhash;
    startTx.feePayer = (provider as AnchorProvider).wallet.publicKey;
    startTx.partialSign(...partialSigners);
    const startTxSignature = await crunchServiceWithCoordinatorWallet
      .getProgram()
      .provider.sendAndConfirm(startTx);

    log.info("started crunch in transaction", startTxSignature);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    log.info("started crunch", crunch, crunch.state.started);
    log.info("started crunch state", crunch.state.started);
    expect(crunch.state.started).not.toBeUndefined();
  });

  it("registers a cruncher", async () => {
    const program = cruncherServiceWithUserWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;

    const tx = await cruncherServiceWithUserWallet.registerCruncher(
      crunchAddress,
      "cruncher for crunch spec"
    );
    await waitForConfirmation(tx, (program.provider as AnchorProvider).connection, {
      timeoutMs: 60000,
      commitment: "finalized",
    });
    log.info("registered cruncher", tx);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const cruncher = await crunchAccountService.getCruncher(wallet.publicKey);
    const claimRecord = await crunchAccountService.getPayoutClaimRecordForCruncher(
      crunchAddress,
      cruncher.address
    );

    log.info("crunch", crunch);
    log.info("cruncher", cruncher);
    expect(claimRecord.account.checkpointIndex).toBe(0);
    expect(claimRecord.account.cruncherIndex).toBe(0);
  }, 60000);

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
    const addModel1tx = await cruncherServiceWithUserWallet.addOrUpdateModel(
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
    const activeModel = crunchModels.account.models[0];
    expect(activeModel.desiredState.start).not.toBeUndefined();
    expect(activeModel.modelKey.toBase58()).toBe(model_1.address.toBase58());

    /* 
      A new submission gets a new submission id, which will also trigger a new signature
    */
    const new_submission_id = "submission1_updated";
    const signatureResponseOnUpdate = signModelWithApiDataSigner(
      cruncherData.cruncherAddress,
      new_submission_id,
      "resource1",
      Date.now()
    );
    await cruncherServiceWithUserWallet.addOrUpdateModel(
      crunchAddress,
      model_id_1,
      signatureResponseOnUpdate.signature,
      {
        submissionId: new_submission_id,
        resourceId: "resource1",
        hardwareType: "GPU",
        desiredState: "STOP",
        metadata,
      }
    );
    let crunchModelsUpdated = await crunchAccountService.getCrunchModels(crunchAddress);
    expect(crunchModelsUpdated.account.models.length).toBe(1);
    const activeModelUpdated = crunchModelsUpdated.account.models[0];
    expect(activeModelUpdated.desiredState.start).toBeUndefined();
    expect(activeModelUpdated.desiredState.stop).not.toBeUndefined();
    expect(activeModelUpdated.modelKey.toBase58()).toBe(model_1.address.toBase58());

    const model_1_updated = await crunchAccountService.getModel(
      cruncherData.cruncherAddress,
      model_id_1
    );
    expect(model_1_updated.account.submissionId).toBe(new_submission_id);
    expect(model_1_updated.account.resourceId).toBe("resource1");
    expect(model_1_updated.account.signature).toBe(signatureResponseOnUpdate.signature);
  });

  it("returns the correct models", async () => {
    const userWalletPK = (cruncherServiceWithUserWallet.getProgram().provider as AnchorProvider)
      .wallet.publicKey;
    const cruncher_models = await cruncherServiceWithUserWallet.getCruncherModels(
      userWalletPK,
      crunchAddress
    );
    expect(cruncher_models.length).toBe(1);
    const model = cruncher_models[0];

    const cruncherAddress = await crunchAccountService.getCruncherAddress(userWalletPK);
    expect(model.owner.toBase58()).toEqual(cruncherAddress.toBase58());
    expect(model.desiredState).toEqual("STOP");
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
    //was already updated in the double addModel call above
    expect(activeModel.desiredState.start).toBeUndefined();
    expect(activeModel.desiredState.stop).not.toBeUndefined();

    const new_resource_id = "resource2";
    const signatureResponse2 = signModelWithApiDataSigner(
      cruncherData.cruncherAddress,
      null,
      new_resource_id,
      Date.now()
    );

    const tx = await cruncherServiceWithUserWallet.updateModel(
      crunchAddress,
      model_id_1,
      signatureResponse2.signature,
      {
        submissionId: null,
        resourceId: new_resource_id,
        desiredState: "STOP",
        hardwareType: null,
      }
    );
    log.info("udpate model 1", tx);

    const model = await crunchAccountService.getModel(cruncherData.cruncherAddress, model_id_1);
    expect(model.account.resourceId).toBe(new_resource_id);
    expect(model.account.submissionId).toBe("submission1_updated");
    expect(model.account.signature).toBe(signatureResponse2.signature);

    crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);
    activeModel = crunchModels.account.models[0];
    log.info("activeModel after update", activeModel);
    expect(activeModel.desiredState.stop).not.toBeUndefined();
    expect(activeModel.desiredState.start).toBeUndefined();
  });

  it("initializes a payout checkpoint", async () => {
    const prizes = await getPrizes({});
    log.info("prizes initializing payout checkpoint", prizes);
    const totalPrizeAmount = prizes.reduce((acc, prize) => acc + Number(prize.prize), 0);

    log.info("initializing payout checkpoint with prizes", prizes);
    const preparedPrizes = await crunchServiceWithCoordinatorWallet.checkpointPreparePrizes(
      crunchName,
      prizes
    );
    const instructions = await crunchServiceWithCoordinatorWallet.checkpointCreate(
      crunchName,
      preparedPrizes
    );

    // Execute the checkpoint creation instructions
    const signatures = [];
    for (const instruction of instructions) {
      const tx = new Transaction().add(instruction);
      const signature = await crunchServiceWithCoordinatorWallet
        .getProgram()
        .provider.sendAndConfirm(tx);
      signatures.push(signature);
    }
    log.info("initialized payout checkpoint", signatures);

    const checkpointAccountWithAddress = await crunchAccountService.getCurrentCheckpoint(
      crunchAddress
    );

    const checkpoint = checkpointAccountWithAddress.account;
    //count the uniquer models in the prizes
    const uniqueModels = new Set(prizes.map((prize) => prize.model));
    expect(checkpoint.prizes.length).toBe(uniqueModels.size);
    const totalAmountInCheckpoint = checkpoint.prizes.reduce(
      (acc, prize) => acc + Number(prize.prize),
      0
    );
    expect(totalAmountInCheckpoint).toBe(totalPrizeAmount);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    log.info("crunch in spec", crunchAddress.toBase58(), checkpoint.index, crunch);
    expect(crunch.lastCheckpointIndex).toBe(checkpoint.index);
  });

  it("initializes another payout checkpoint", async () => {
    const prizes = await getPrizes({ prizeMultiplier: 2 });
    log.info("initializing payout checkpoint with prizes", prizes);
    const preparedPrizes = await crunchServiceWithCoordinatorWallet.checkpointPreparePrizes(
      crunchName,
      prizes
    );
    const instructions = await crunchServiceWithCoordinatorWallet.checkpointCreate(
      crunchName,
      preparedPrizes
    );

    // Execute the checkpoint creation instructions
    const signatures = [];
    for (const instruction of instructions) {
      const tx = new Transaction().add(instruction);
      const signature = await crunchServiceWithCoordinatorWallet
        .getProgram()
        .provider.sendAndConfirm(tx);
      signatures.push(signature);
    }
    log.info("initialized payout checkpoint", signatures);
  });

  it("returns claimable checkpoints", async () => {
    const claimableCheckpoints = await cruncherServiceWithUserWallet.getClaimableCheckpoints(
      crunchAddress
    );
    log.info("claimable checkpoints", claimableCheckpoints);
    //there is 1 claimable checkpoint
    expect(claimableCheckpoints.length).toBe(2);
    const amountForCruncher1 = 1 + 3 + 5 + 7 + 9;
    expect(claimableCheckpoints[0].amount).toBe(amountForCruncher1);
    //checkpoint 2 has 2x the prize amount
    expect(claimableCheckpoints[1].amount).toBe(2 * amountForCruncher1);
  });

  it("returns all claimable checkpoints", async () => {
    const claimableCheckpoints = await cruncherServiceWithUserWallet.getAllClaimableCheckpoints();
    log.info("claimable checkpoints", claimableCheckpoints);
    //there is 1 claimable checkpoint
    expect(Array.from(claimableCheckpoints.keys()).length).toBe(2);
    expect(claimableCheckpoints.get(crunchName).length).toBe(3);
  });

  it("claims a checkpoint", async () => {
    const program = cruncherServiceWithUserWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;
    const config = await crunchAccountService.getCoordinatorConfig();
    const usdcTokenAccountAddress = await getAssociatedTokenAddressSync(
      config.usdcMint,
      wallet.publicKey,
      false
    );
    let usdcTokenAccount = await getAccount(program.provider.connection, usdcTokenAccountAddress);
    const initialAmount = Number(usdcTokenAccount.amount);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const rewardVault = await getAccount(program.provider.connection, crunch.rewardVault);
    log.info("reward vault in spec", rewardVault);

    const claimableCheckpoints = await cruncherServiceWithUserWallet.getClaimableCheckpoints(
      crunchAddress
    );
    expect(claimableCheckpoints.length).toBeGreaterThan(0);
    const totalAmountToClaim = claimableCheckpoints.reduce(
      (acc, checkpoint) => acc + Number(checkpoint.amount),
      0
    );
    log.info("total amount to claim", totalAmountToClaim);
    const cruncher = await crunchAccountService.getCruncher(wallet.publicKey);
    log.info("claiming checkpoint", cruncher.address.toBase58(), claimableCheckpoints[0]);

    const tx = await cruncherServiceWithUserWallet.claimCheckpoints(crunchAddress);
    if (tx) {
      await waitForConfirmation(tx, (program.provider as AnchorProvider).connection);
    }

    const claimableCheckpointsAfterClaim =
      await cruncherServiceWithUserWallet.getClaimableCheckpoints(crunchAddress);
    expect(claimableCheckpointsAfterClaim.length).toBe(0);

    log.info("claimed checkpoint", tx);

    usdcTokenAccount = await getAccount(program.provider.connection, usdcTokenAccountAddress);
    expect(Number(usdcTokenAccount.amount)).toBe(initialAmount + totalAmountToClaim);

    const claimRecord = await crunchAccountService.getPayoutClaimRecordForCruncher(
      crunchAddress,
      cruncher.address
    );

    expect(claimRecord.account.checkpointIndex).toBe(claimableCheckpoints.length + 1); //one was already claimed in the previous test

    const checkpoints = await crunchAccountService.getCheckpointsForCrunch(crunchAddress);
    const firstCheckpoint = checkpoints[0];
    expect(firstCheckpoint.account.status.fullyClaimed).toBeUndefined();

    //last checkpoint should be fully claimed, becuase there is only one prize in it
    const lastCheckpoint = checkpoints[checkpoints.length - 1];
    expect(lastCheckpoint.account.status.fullyClaimed).not.toBeUndefined();
  }, 10000);
});
