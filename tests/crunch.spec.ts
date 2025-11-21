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
  updateClaimExpirySeconds,
  requestAirdrop,
  usdcInLowestDenomination,
  log,
  setLevel,
  addCoordinatorToPoolData,
  StakingClient,
} from "@crunchdao/sdk";
import { signModel } from "@crunchdao/sdk/model-sign";
import { loadKeypair } from "@crunchdao/shared-cli";
import {
  CruncherService,
  CruncherServiceDoesNotExistError,
  CruncherServiceWithContext,
  getPriorityFeeMedian,
  waitForConfirmation,
} from "@crunchdao/sdk";
import { cruncherDataFromService } from "./crunch.spec.helpers";
import {
  convert_to_smallest_crunch_unit,
  getPrizes,
  setupCoordinatorPoolProgram,
  setupProgram,
  signRemotePayer,
} from "./spec.utils";
import { initializeTestAccounts } from "./spec.accounts.initialize";

setLevel("silent");

export const USER_WITHTOKENACCOUNTS_KEYPAIR = loadKeypair(
  "./accounts/user-without_atas-keypair.json"
);

const MODEL_SIGNER_KEYPAIR = loadKeypair("./accounts/api-data-signer-keypair.json");
const COORDINATOR_HACKER_KEYPAIR = loadKeypair("./accounts/coordinator-hacker.json");
const USER_HACKER_UNREGISTERED_KEYPAIR = loadKeypair("./accounts/user-unregistered.json");
const USER_PUBKEY = new PublicKey("AKo4w2NtYWBH36DiWvduwLHvM3WvA7wNSmS4QJ3m9adG");
const USER_KEYPAIR = loadKeypair("./accounts/user.json");
const COORDINATOR_KEYPAIR_FOR_CRUNCH = loadKeypair("./accounts/staking_coordinator.json");
const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
const CRUNCH_REGISTRATION_STATE_SEED = "crunch_registration_state_2";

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
  const DEPOSIT_AMOUNT = 20_000;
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

    crunchServiceWithCoordinatorHackerWallet = CrunchServiceWithContext({
      program: await setupProgram(COORDINATOR_HACKER_KEYPAIR),
    });
    // ***** SETUP AUTHORITY WALLET AND PROGRAM *****

    crunchServiceWithAuthorityWallet = CrunchServiceWithContext({
      program: await setupProgram(AUTHORITY_KEYPAIR),
    });

    const authorityWallet = (
      crunchServiceWithAuthorityWallet.getProgram().provider as AnchorProvider
    ).wallet;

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

    //SETUP USER WITHOUT TOKENACCOUNTS PROGRAM
    cruncherServiceWithUserWithoutTokenAccountsWallet = CruncherServiceWithContext({
      program: await setupProgram(USER_WITHTOKENACCOUNTS_KEYPAIR),
      CRUNCH_FEE_RELAYER_WALLET: AUTHORITY_KEYPAIR.publicKey,
      remoteSigner: currentSignRemotePayer,
      getPriorityFee: getPriorityFee,
    });

    //SETUP UNREGISTERED USER
    cruncherServiceWithUserUnregisteredWallet = CruncherServiceWithContext({
      program: await setupProgram(USER_HACKER_UNREGISTERED_KEYPAIR),
      CRUNCH_FEE_RELAYER_WALLET: AUTHORITY_KEYPAIR.publicKey,
      remoteSigner: currentSignRemotePayer,
      getPriorityFee: getPriorityFee,
    });

    // ***** SETUP CONNECTION *****

    const connection = crunchServiceWithCoordinatorWallet.getProgram().provider.connection;

    await requestAirdrop(connection, AUTHORITY_KEYPAIR.publicKey, 100);

    //needs a lot of sold to fund the coordinator pool account
    await requestAirdrop(connection, COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey, 100);

    //only this user needs to have some sol, otherwise cannot create a TokenAccount
    await requestAirdrop(connection, USER_HACKER_UNREGISTERED_KEYPAIR.publicKey, 1);

    await requestAirdrop(connection, COORDINATOR_HACKER_KEYPAIR.publicKey, 1);

    log.info(
      "KEYPAIRS:: authority, coordinator, cruncher",
      authorityWallet.publicKey.toBase58(),
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey.toBase58(),
      USER_KEYPAIR.publicKey.toBase58()
    );
    crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    crunchAddress2 = crunchAccountService.getCrunchAddress(crunchName2);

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
    await expect(async () => {
      const instruction = await crunchServiceWithCoordinatorWallet.createCrunchInstruction(
        {
          name: crunchName,
          payoutAmount: usdcInLowestDenomination(100),
          maxModelsPerCruncher: 1,
        },
        COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
      );
      const tx = new Transaction().add(instruction);
      await crunchServiceWithCoordinatorWallet.getProgram().provider.sendAndConfirm(tx);
    }).rejects.toThrow("OnlyApprovedCoordinatorsAllowed");
  });

  it("registers and approves a hacker coordinator", async () => {
    const program = crunchServiceWithCoordinatorHackerWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;

    await registerCoordinator(program, "hacker coordinator");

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

  it("will still fail now because the coordinator is not registered and has no self stake in the coordinator pool", async () => {
    try {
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
      expect(true).toBe(false); //should not reach here
    } catch (e) {
      log.info("expected error on create crunch without self stake", e);
    }
  });

  it("will register the coordinator in the coordinator pool and stake enough to pass the min self stake requirement", async () => {
    const poolProgram = await setupCoordinatorPoolProgram(AUTHORITY_KEYPAIR);
    await addCoordinatorToPoolData(poolProgram, COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey);

    const wallet = new anchor.Wallet(COORDINATOR_KEYPAIR_FOR_CRUNCH);
    const connection = coordinatorPoolProgram.provider.connection;
    const stakingClient = new StakingClient({
      connection,
      wallet,
    });

    const amountToDelegate = await convert_to_smallest_crunch_unit(connection, 4);
    const amountToDeposit = await convert_to_smallest_crunch_unit(connection, 5);
    //first deposit to create stake account, positions account etc
    await stakingClient.depositAmount(amountToDeposit);
    try {
      await stakingClient.stakeToCoordinator(
        COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey,
        amountToDelegate
      );
    } catch (e) {
      console.error("Error staking to coordinator:", e);
      throw e;
    }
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

    const coordinatorAddress = crunchAccountService.getCoordinatorAddress(
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    expect(crunch.name).toBe(crunchName);
    expect(crunch.state.created).not.toBeNull();
    expect(crunch.coordinator.toBase58()).toBe(coordinatorAddress.toBase58());

    const instruction2 = await crunchServiceWithCoordinatorWallet.createCrunchInstruction(
      {
        name: crunchName2,
        payoutAmount,
        maxModelsPerCruncher: 1,
      },
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    const tx2 = new Transaction().add(instruction2);
    await crunchServiceWithCoordinatorWallet.getProgram().provider.sendAndConfirm(tx2);
    const crunch2 = await crunchAccountService.getCrunch(crunchAddress2);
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
    await expect(async () => {
      const instructions = await crunchServiceWithCoordinatorWallet.endCrunchInstructions(
        crunchName,
        COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
      );
      const tx = new Transaction().add(...instructions);
      await crunchServiceWithCoordinatorWallet.getProgram().provider.sendAndConfirm(tx);
    }).rejects.toThrow("InvalidCrunchStateToEnd");
  });

  it("starts a crunch before the deposit is made, should fail", async () => {
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    log.info("crunch start", crunch, crunch.payoutAmount);

    await expect(async () => {
      const instruction = await crunchServiceWithCoordinatorWallet.startCrunchInstruction(
        crunchName,
        COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
      );
      const tx = new Transaction().add(instruction);
      await crunchServiceWithCoordinatorWallet.getProgram().provider.sendAndConfirm(tx);
    }).rejects.toThrow("RewardVaultInsufficientFunds");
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

    //crunch 2
    const instruction2 = await crunchServiceWithCoordinatorWallet.depositRewardUsdcInstruction(
      crunchAddress2,
      DEPOSIT_AMOUNT,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    const tx2 = new Transaction().add(instruction2);
    const txSignature2 = await crunchServiceWithCoordinatorWallet
      .getProgram()
      .provider.sendAndConfirm(tx2);
    await waitForConfirmation(txSignature2, (program.provider as AnchorProvider).connection);
  });

  it("errors when started without wrong authority", async () => {
    //this errors because you cannot start the crunch, because the crunch is attached to the coordiantor
    //the crunch cannot be found, the exact error depends on the account resolution so not specifying an error
    await expect(async () => {
      const instruction = await crunchServiceWithCoordinatorHackerWallet.startCrunchInstruction(
        crunchName,
        COORDINATOR_HACKER_KEYPAIR.publicKey
      );
      const tx = new Transaction().add(instruction);
      await crunchServiceWithCoordinatorHackerWallet.getProgram().provider.sendAndConfirm(tx);
    }).rejects.toThrow();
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
    const startInstruction = await crunchServiceWithCoordinatorWallet.startCrunchInstruction(
      crunchName,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    const startTx = new Transaction().add(startInstruction);
    const startTxSignature = await crunchServiceWithCoordinatorWallet
      .getProgram()
      .provider.sendAndConfirm(startTx);
    log.info("started crunch in transaction", startTxSignature);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    log.info("started crunch", crunch, crunch.state.started);
    log.info("started crunch state", crunch.state.started);
    expect(crunch.state.started).not.toBeUndefined();

    const startInstruction2 = await crunchServiceWithCoordinatorWallet.startCrunchInstruction(
      crunchName2,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    const startTx2 = new Transaction().add(startInstruction2);
    await crunchServiceWithCoordinatorWallet.getProgram().provider.sendAndConfirm(startTx2);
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
              crunchName,
              "id1",
              signatureResponse.signature,
              "submission1",
              "resource1",
              "GPU",
              "START",
              Buffer.from([])
            )
            .accounts({
              payer: AUTHORITY_KEYPAIR.publicKey,
            })
            .transaction()
        )
    ).rejects.toThrow("AccountNotInitialized");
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
    ).rejects.toThrow("AccountNotInitialized");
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

    const [registrationStateAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from(CRUNCH_REGISTRATION_STATE_SEED), crunchAddress.toBuffer()],
      program.programId
    );
    const registrationState = await program.account.crunchRegistrationState.fetch(
      registrationStateAddress
    );
    expect(registrationState.nextIndex).toBe(1);

    await cruncherServiceWithUserWithoutTokenAccountsWallet.registerCruncher(
      crunchAddress,
      "cruncher without atas"
    );

    await cruncherServiceWithUserWithoutTokenAccountsWallet.registerCruncher(
      crunchAddress2,
      "cruncher without atas"
    );

    await cruncherServiceWithUserWallet.registerCruncher(crunchAddress2, "cruncher");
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

  it("updates a model by model_id, but the model id passed in is not in crunch2, but was added to crunch1, should fail", async () => {
    const model_id_1 = "id_6";
    //first add a model to the crunch but with a different model_id
    await cruncherServiceWithUserWallet.addModel(crunchAddress2, model_id_1, "signature1", {
      submissionId: "submission1",
      resourceId: "resource2",
      hardwareType: "GPU",
      desiredState: "START",
    });

    //when you try to update a model that is not in the crunch, it interprets this as a trying to add a new model
    //but the crunch already has the max amount of models (1), so it fails with CruncherAlreadyHasMaxModels
    //which is not super intuitive, but it is what it is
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
    ).rejects.toThrow("CruncherAlreadyHasMaxModels");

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

  it("initializes a payout checkpoint with the wrong owner/authority", async () => {
    const prizes = await getPrizes({ length: 1 });
    await expect(async () => {
      const preparedPrizes = await crunchServiceWithCoordinatorHackerWallet.checkpointPreparePrizes(
        crunchName,
        prizes
      );
      const instructions = await crunchServiceWithCoordinatorHackerWallet.checkpointCreate(
        crunchName,
        preparedPrizes
      );
      // Execute the checkpoint creation instructions to trigger authorization error
      for (const instruction of instructions) {
        const tx = new Transaction().add(instruction);
        await crunchServiceWithCoordinatorHackerWallet.getProgram().provider.sendAndConfirm(tx);
      }
    }).rejects.toThrow("ConstraintHasOne");
  });

  it("initializes a payout checkpoint", async () => {
    setLevel("silent");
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
    expect(totalAmountInCheckpoint).toBe(usdcInLowestDenomination(totalPrizeAmount));

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    log.info("crunch in spec", crunchAddress.toBase58(), checkpoint.index, crunch);
    expect(crunch.lastCheckpointIndex).toBe(checkpoint.index);
    setLevel("silent");
  });

  it("errors when withdraws usdc from the reward vault while the crunch is not ended", async () => {
    setLevel("silent");
    const checkpoint = await crunchAccountService.getCurrentCheckpoint(crunchAddress);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    log.info("crunch", crunch.lastCheckpointIndex);
    log.info("checkpoint", checkpoint.account.index);
    const checkpointAddress = await crunchAccountService.getCheckpointAddress(
      crunchAddress,
      crunch.lastCheckpointIndex
    );
    log.info("crunch address", crunchAddress.toBase58());
    log.info("checkpoint address", checkpointAddress.toBase58());
    const connection = crunchServiceWithCoordinatorWallet.getProgram().provider.connection;
    const checkpointAccount = await connection.getAccountInfo(checkpointAddress);
    log.info("checkpointAccount", checkpointAccount);
    log.info(
      "crunch name",
      crunchName,
      crunchAccountService.getCrunchAddress(crunchName).toBase58()
    );
    await expect(async () => {
      const instruction = await crunchServiceWithCoordinatorWallet.drainUsdcFromCrunchInstruction(
        crunchName,
        COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
      );
      const tx = new Transaction().add(instruction);
      await crunchServiceWithCoordinatorWallet.getProgram().provider.sendAndConfirm(tx);
    }).rejects.toThrow("CrunchMarginNotPaidout");
  });

  it("initializes another payout checkpoint", async () => {
    setLevel("silent");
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
    setLevel("silent");
  });

  it("errors when ended with wrong authority", async () => {
    await expect(async () => {
      const instructions = await crunchServiceWithCoordinatorHackerWallet.endCrunchInstructions(
        crunchName,
        COORDINATOR_HACKER_KEYPAIR.publicKey
      );
      const tx = new Transaction().add(...instructions);
      await crunchServiceWithCoordinatorHackerWallet.getProgram().provider.sendAndConfirm(tx);
    }).rejects.toThrow("Error Code: ConstraintHasOne");
  });

  it("distributes the margins for a crunch before after it is ended and margins have been paid out, it fails", async () => {
    await expect(
      async () => await crunchServiceWithCoordinatorWallet.payoutMargin(crunchName)
    ).rejects.toThrow("InvalidCrunchStateToPayoutMargin");
  });

  it("returns claimable checkpoints", async () => {
    setLevel("silent");
    const claimableCheckpoints = await cruncherServiceWithUserWallet.getClaimableCheckpoints(
      crunchAddress
    );
    log.info("claimable checkpoints", claimableCheckpoints);
    setLevel("silent");
    //there is 1 claimable checkpoint
    expect(claimableCheckpoints.length).toBe(2);
    const amountForCruncher1 = usdcInLowestDenomination(1 + 3 + 5 + 7 + 9);
    expect(claimableCheckpoints[0].amount).toBe(amountForCruncher1);
    //checkpoint 2 has 2x the prize amount
    expect(claimableCheckpoints[1].amount).toBe(2 * amountForCruncher1);
  });

  it("sets another checkpoint with one prize, to check if it gets fully claimed", async () => {
    setLevel("silent");
    const prizes = await getPrizes({ length: 1 });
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
    setLevel("silent");
  });

  it("returns all claimable checkpoints", async () => {
    setLevel("silent");
    const claimableCheckpoints = await cruncherServiceWithUserWallet.getAllClaimableCheckpoints();
    log.info("claimable checkpoints", claimableCheckpoints);
    setLevel("silent");
    //there is 1 claimable checkpoint
    expect(Array.from(claimableCheckpoints.keys()).length).toBe(2);
    expect(claimableCheckpoints.get(crunchName).length).toBe(3);
    expect(claimableCheckpoints.get(crunchName2).length).toBe(0);
  });

  it("claims the next checkpoint", async () => {
    setLevel("silent");
    const mockCallback = jest.fn();
    const result = await cruncherServiceWithUserWallet.claimNextCheckpoint(
      crunchAddress,
      mockCallback
    );
    log.info("claimed next checkpoint", result);
    expect(result.checkpointIndex).toBe(1);
    expect(result.lastCheckpointIndex).toBe(3);

    expect(mockCallback).toHaveBeenCalledWith("finalized", { prizeAmount: 25000000 });
    expect(mockCallback).toHaveBeenCalledWith("confirmed", { prizeAmount: 25000000 });
    expect(mockCallback).toHaveBeenCalledWith("processed", { prizeAmount: 25000000 });

    setLevel("silent");
  }, 100000);

  it("creates tokens accounts", async () => {
    setLevel("silent");
    const program = cruncherServiceWithUserWallet.getProgram();
    const wallet = (program.provider as anchor.AnchorProvider).wallet;
    const cruncher = await crunchAccountService.getCruncher(wallet.publicKey);
    const crunchers = new Set<PublicKey>();
    crunchers.add(cruncher.address);
    await crunchServiceWithCoordinatorWallet.createTokenAccounts(crunchers);
    setLevel("silent");
  });

  it("claims a checkpoint", async () => {
    setLevel("silent");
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
    setLevel("silent");

    const checkpoints = await crunchAccountService.getCheckpointsForCrunch(crunchAddress);
    const firstCheckpoint = checkpoints[0];
    expect(firstCheckpoint.account.status.fullyClaimed).toBeUndefined();

    //last checkpoint should be fully claimed, becuase there is only one prize in it
    const lastCheckpoint = checkpoints[checkpoints.length - 1];
    expect(lastCheckpoint.account.status.fullyClaimed).not.toBeUndefined();
  }, 10000);

  it("start the crunch while started, created, it fails", async () => {
    setLevel("silent");
    await expect(async () => {
      const instruction = await crunchServiceWithCoordinatorWallet.startCrunchInstruction(
        crunchName,
        COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
      );
      const tx = new Transaction().add(instruction);
      await crunchServiceWithCoordinatorWallet.getProgram().provider.sendAndConfirm(tx);
    }).rejects.toThrow("InvalidCrunchStateToStart");
  });

  it("ends a crunch", async () => {
    setLevel("silent");
    //make sure autority wallets are there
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

    const instructions = await crunchServiceWithCoordinatorWallet.endCrunchInstructions(
      crunchName,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    const tx = new Transaction().add(...instructions);
    const txSignature = await crunchServiceWithCoordinatorWallet
      .getProgram()
      .provider.sendAndConfirm(tx);
    log.info("ended crunch", txSignature);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    expect(crunch.state.marginPaidout).not.toBeUndefined();
  });

  it("distributes the margins for a crunch with the wrong coordinator, it fails", async () => {
    setLevel("silent");
    await expect(
      async () => await crunchServiceWithCoordinatorHackerWallet.payoutMargin(crunchName)
    ).rejects.toThrow("ConstraintHasOne");
  });

  it("crunch ended check the margin distribution for a crunch", async () => {
    setLevel("silent");
    const config = await crunchAccountService.getCoordinatorConfig();

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    log.info("fetching burn wallet token account for", config.burnWallet.toBase58());

    const burnWalletTokenAccountAddress = await getAssociatedTokenAddressSync(
      config.usdcMint,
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
      config.usdcMint,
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
    const config = await crunchAccountService.getCoordinatorConfig();
    await getOrCreateAssociatedTokenAccount(
      crunchServiceWithCoordinatorHackerWallet.getProgram().provider.connection,
      COORDINATOR_HACKER_KEYPAIR,
      config.usdcMint,
      COORDINATOR_HACKER_KEYPAIR.publicKey,
      false
    );
    await expect(async () => {
      const instruction =
        await crunchServiceWithCoordinatorHackerWallet.drainUsdcFromCrunchInstruction(
          crunchName,
          COORDINATOR_HACKER_KEYPAIR.publicKey
        );
      const tx = new Transaction().add(instruction);
      await crunchServiceWithCoordinatorHackerWallet.getProgram().provider.sendAndConfirm(tx);
    }).rejects.toThrow("ConstraintHasOne");
  });

  it("draining the usdc from the reward vault set the reward vault to 0, it fails because the checkpoint is too young", async () => {
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const connection = crunchServiceWithCoordinatorWallet.getProgram().provider.connection;

    const config = await crunchAccountService.getCoordinatorConfig();
    expect(config.claimExpirySeconds).toBeGreaterThan(0);

    let vaultATA = await getAccount(connection, crunch.rewardVault);
    expect(Number(vaultATA.amount)).toBeGreaterThan(0);

    await expect(async () => {
      const instruction = await crunchServiceWithCoordinatorWallet.drainUsdcFromCrunchInstruction(
        crunchName,
        COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
      );
      const tx = new Transaction().add(instruction);
      await crunchServiceWithCoordinatorWallet.getProgram().provider.sendAndConfirm(tx);
    }).rejects.toThrow("CheckpointTooYoung.");
  });

  it("updates the claim expiry seconds to 0, disable the checkpoint age check", async () => {
    await updateClaimExpirySeconds(crunchServiceWithAuthorityWallet.getProgram(), 0);
    const config = await crunchAccountService.getCoordinatorConfig();
    expect(config.claimExpirySeconds).toBe(0);
  });

  it("draining the usdc from the reward vault set the reward vault to 0, works now because the claim expiry time is 0", async () => {
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const connection = crunchServiceWithCoordinatorWallet.getProgram().provider.connection;

    let vaultATA = await getAccount(connection, crunch.rewardVault);
    expect(Number(vaultATA.amount)).toBeGreaterThan(0);

    const instruction = await crunchServiceWithCoordinatorWallet.drainUsdcFromCrunchInstruction(
      crunchName,
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    const tx = new Transaction().add(instruction);
    await crunchServiceWithCoordinatorWallet.getProgram().provider.sendAndConfirm(tx);

    vaultATA = await getAccount(connection, crunch.rewardVault);
    expect(Number(vaultATA.amount)).toBe(0);
  });
});
