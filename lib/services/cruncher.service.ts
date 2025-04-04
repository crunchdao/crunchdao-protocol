import { AnchorProvider, Program } from "@coral-xyz/anchor";

import { PublicKey, Transaction } from "@solana/web3.js";

import logger, { setLevel } from "../utils/logging";

import { Coordinator } from "../../target/types/coordinator";
import {
  CrunchAccountService,
  CrunchAccountServiceWithContext,
  CruncherAccount,
} from "./crunch.account.service";

import { AccountWithAddress, CruncherModelWithDesiredState } from "./types";

export type HardwareType = "GPU" | "CPU";
export type DesiredState = "START" | "STOP";

import { getConstantIntValue } from "../utils/idlutils";
import { waitForConfirmation } from "../utils/utils";
import {
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAccount,
} from "@solana/spl-token";

type ClaimableCheckpoint = {
  amount: number;
  timestamp: number;
  checkpointIndex: number;
  crunchAddress: PublicKey;
  crunchName: string;
};

export type CruncherService = {
  getProgram: () => Program<Coordinator>;
  getAccountService: () => CrunchAccountService;
  getRegisteredCruncher: (
    wallet: PublicKey,
    crunchAddress: PublicKey
  ) => Promise<AccountWithAddress<CruncherAccount>>;
  createCruncher: (name: string) => Promise<string>;
  registerCruncher: (crunchName: string, name: string) => Promise<string>;
  getClaimableCheckpoints: (crunchName: string) => Promise<ClaimableCheckpoint[]>;
  claimCheckpoint: (claimableCheckpoint: ClaimableCheckpoint) => Promise<string>;
  addOrUpdateModel: (
    crunchName: string,
    modelId: string,
    signature: string,
    submissionId: string,
    resourceId: string,
    hardwareType: HardwareType,
    desiredState: DesiredState,
    metadata?: any | null
  ) => Promise<string>;
  addModel: (
    crunchName: string,
    modelId: string,
    signature: string,
    createModelData: {
      submissionId: string;
      resourceId: string;
      desiredState: DesiredState;
      hardwareType: HardwareType;
      metadata?: any | null;
    }
  ) => Promise<string>;
  updateModel: (
    crunchName: string,
    modelId: string,
    signature: string,
    updateModelData: {
      submissionId: string | null;
      resourceId: string | null;
      desiredState: DesiredState | null;
      hardwareType: HardwareType | null;
      metadata?: any | null;
    }
  ) => Promise<string>;
  getCruncherModels: (
    wallet: PublicKey,
    crunchAddress: PublicKey
  ) => Promise<CruncherModelWithDesiredState[]>;
  useCrunchFeeRelayerWallet: (transaction: Transaction) => Promise<string>;
};

type CruncherContext = {
  program: Program<Coordinator>;
  CRUNCH_FEE_RELAYER_WALLET: PublicKey;
  remoteSigner: (tx: Buffer) => Promise<{ signedTransaction: string }>;
};

export class CruncherServiceDoesNotExistError extends Error {
  constructor(message: string) {
    super(message); // Call the constructor of the base class `Error`
    this.name = "CruncherDoesNotExistError"; // Set the error name to your custom error class name
    // Set the prototype explicitly to maintain the correct prototype chain
    Object.setPrototypeOf(this, CruncherServiceDoesNotExistError.prototype);
  }
}

export class CruncherServiceNotRegisteredError extends Error {
  constructor(message: string) {
    super(message); // Call the constructor of the base class `Error`
    this.name = "CruncherNotRegisteredError"; // Set the error name to your custom error class name
    // Set the prototype explicitly to maintain the correct prototype chain
    Object.setPrototypeOf(this, CruncherServiceDoesNotExistError.prototype);
  }
}

export const CruncherServiceWithContext = function (context: CruncherContext): CruncherService {
  const { program, CRUNCH_FEE_RELAYER_WALLET, remoteSigner } = context;

  const crunchAccountService = CrunchAccountServiceWithContext({
    program,
  });

  const getProgram = () => program;
  const getAccountService = () => crunchAccountService;

  async function getCruncherModels(
    wallet: PublicKey,
    crunchAddress: PublicKey
  ): Promise<CruncherModelWithDesiredState[]> {
    const cruncherWithAddress = await getRegisteredCruncher(wallet, crunchAddress);

    const crunch = await getAccountService().getCrunch(crunchAddress);

    const allCrunchers = crunch.crunchers;

    const currentCruncherIndex = allCrunchers.findIndex((c) =>
      c.equals(cruncherWithAddress.address)
    );

    if (currentCruncherIndex === -1) {
      throw new Error("Cruncher not found in the list of crunchers");
    }

    const crunchModels = await getAccountService().getCrunchModels(crunchAddress);

    const cruncherModelForCruncher = crunchModels.account.models.filter((model) => {
      return model.cruncherIndex === currentCruncherIndex;
    });

    const cruncherModelKeys = cruncherModelForCruncher.map((model) => model.modelKey);

    const cruncherModels = await program.account.model.fetchMultiple(cruncherModelKeys);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const modelsDict: { [key: string]: any } = {};

    cruncherModelKeys.forEach((key, index) => {
      modelsDict[key.toBase58()] = cruncherModels[index];
    });

    const cruncherModelsWithState = cruncherModelForCruncher.map((crunchModel) => {
      const modelKeyBase58 = crunchModel.modelKey.toBase58();
      if (!modelsDict[modelKeyBase58]) {
        throw new Error(`Model not found for key ${modelKeyBase58}`);
      }
      return {
        ...modelsDict[modelKeyBase58],
        hardwareType: Object.keys(modelsDict[modelKeyBase58].hardwareType)
          .find((key) => modelsDict[modelKeyBase58].hardwareType[key])
          ?.toUpperCase() as HardwareType,
        desiredState: Object.keys(crunchModel.desiredState)
          .find((key) => crunchModel.desiredState[key])
          ?.toUpperCase() as DesiredState,
      };
    });

    return cruncherModelsWithState;
  }

  async function getCruncher(wallet: PublicKey): Promise<AccountWithAddress<CruncherAccount>> {
    try {
      return await crunchAccountService.getCruncher(wallet);
    } catch (e) {
      logger.error("cruncher not found", e);
      if (e instanceof Error && e.message.includes("Account does not exist")) {
        throw new CruncherServiceDoesNotExistError("Cruncher does not exist, create one first");
      }
      throw e;
    }
  }

  async function getRegisteredCruncher(
    wallet: PublicKey,
    crunchAddress: PublicKey
  ): Promise<AccountWithAddress<CruncherAccount>> {
    const cruncher = await getCruncher(wallet);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const cruncherKey = crunch.crunchers.find((c) => cruncher.address.toBase58() == c.toBase58());
    if (cruncherKey == undefined) {
      throw new CruncherServiceNotRegisteredError(
        `Cruncher not registered with key ${wallet.toBase58()} for crunch ${crunchAddress.toBase58()}, register with the crunch first`
      );
    }
    return cruncher;
  }

  async function useCrunchFeeRelayerWallet(transaction: Transaction) {
    const provider = getProgram().provider as AnchorProvider;
    const { blockhash } = await provider.connection.getLatestBlockhash();
    transaction.recentBlockhash = blockhash;
    transaction.feePayer = CRUNCH_FEE_RELAYER_WALLET;
    logger.debug("transaction before serialize", transaction);
    const wireTransaction = transaction.serialize({
      requireAllSignatures: false, // Allows unsigned transactions to be serialized
      verifySignatures: false,
    });

    const response = await remoteSigner(wireTransaction);
    const data = response as { signedTransaction: string };

    const txOut = Transaction.from(Buffer.from(data.signedTransaction, "base64"));

    const signedTx = await provider.wallet.signTransaction(txOut);

    const signature = await provider.connection.sendRawTransaction(signedTx.serialize());

    await waitForConfirmation(signature, provider.connection);

    return signature;
  }

  async function createCruncher(name: string): Promise<string> {
    if (!CRUNCH_FEE_RELAYER_WALLET) {
      throw new Error("CRUNCH_FEE_RELAYER_WALLET is not set");
    }
    const maxCruncherNameLength = getConstantIntValue(program, "maxCruncherNameLength");
    if (name.length > maxCruncherNameLength) {
      throw new Error(`Cruncher name can be maximal ${maxCruncherNameLength} characters`);
    }
    logger.info("createCruncher::", name);
    const transaction = await program.methods
      .createCruncher(name)
      .accounts({
        payer: CRUNCH_FEE_RELAYER_WALLET,
      })
      .transaction();

    return useCrunchFeeRelayerWallet(transaction);
  }

  async function registerCruncher(crunchName: string, name: string): Promise<string> {
    const maxCruncherNameLength = getConstantIntValue(program, "maxCruncherNameLength");
    if (name.length > maxCruncherNameLength) {
      throw new Error(`Cruncher name can be maximal ${maxCruncherNameLength} characters`);
    }

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    const transaction = await program.methods
      .registerCruncher(crunchName, name)
      .accounts({
        payer: CRUNCH_FEE_RELAYER_WALLET,
      })
      .transaction();
    return useCrunchFeeRelayerWallet(transaction);
  }

  async function addOrUpdateModel(
    crunchName: string,
    modelId: string,
    signature: string,
    resourceId: string,
    submissionId: string,
    hardwareType: HardwareType,
    desiredState: DesiredState,
    metadata?: any | null
  ) {
    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    // Todo: fix the getModel function to check if the model exists
    // This is not correct the first argument should be the cruncher address
    const model = await getAccountService().getModel(crunchAddress, modelId);

    if (model?.account) {
      return await updateModel(crunchName, modelId, signature, {
        submissionId,
        resourceId,
        desiredState,
        hardwareType,
        metadata,
      });
    } else {
      return await addModel(crunchName, modelId, signature, {
        submissionId,
        resourceId,
        desiredState,
        hardwareType,
        metadata,
      });
    }
  }

  const checkModelFieldsLength = (fields: string[]) => {
    const maxModelFieldLength = getConstantIntValue(program, "maxModelFieldLength");
    if (fields.some((field) => field && field.length > maxModelFieldLength)) {
      throw new Error(`Model field can be maximal ${maxModelFieldLength} characters`);
    }
  };

  async function addModel(
    crunchName: string,
    modelId: string,
    signature: string,
    createModelData: {
      submissionId: string;
      resourceId: string;
      desiredState: DesiredState;
      hardwareType: HardwareType;
      metadata?: any | null;
    }
  ): Promise<string> {
    const { submissionId, resourceId, desiredState, hardwareType, metadata } = createModelData;

    checkModelFieldsLength([modelId, resourceId, submissionId]);

    const transaction = await program.methods
      .addModel(
        crunchName,
        modelId,
        signature,
        submissionId,
        resourceId,
        hardwareType,
        desiredState,
        metadata ? Buffer.from(JSON.stringify(metadata)) : null
      )
      .accounts({
        payer: CRUNCH_FEE_RELAYER_WALLET,
      })
      .transaction();

    return useCrunchFeeRelayerWallet(transaction);
  }

  async function updateModel(
    crunchName: string,
    modelId: string,
    signature: string,
    updateModelData: {
      submissionId: string | null;
      resourceId: string | null;
      desiredState: DesiredState | null;
      hardwareType: HardwareType | null;
      metadata?: any | null;
    }
  ): Promise<string> {
    const { submissionId, resourceId, desiredState, hardwareType, metadata } = updateModelData;
    logger.info("updateModel:: ", modelId, submissionId, resourceId, desiredState);

    checkModelFieldsLength([resourceId, submissionId]);

    const transaction = await program.methods
      .updateModel(
        crunchName,
        modelId,
        signature,
        submissionId,
        resourceId,
        hardwareType,
        desiredState,
        metadata ? Buffer.from(JSON.stringify(metadata)) : null
      )
      .transaction();

    return useCrunchFeeRelayerWallet(transaction);
  }

  async function getClaimableCheckpoints(crunchName: string): Promise<ClaimableCheckpoint[]> {
    const provider = getProgram().provider as AnchorProvider;
    const WALLET_PUBLIC_KEY = provider.wallet.publicKey;
    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const checkpoints = await crunchAccountService.getCheckpointsForCrunch(crunchAddress);
    const cruncherAddress = crunchAccountService.getCruncherAddress(WALLET_PUBLIC_KEY);
    const claimRecordAccountAndAddress = await crunchAccountService.getPayoutClaimRecordForCruncher(
      crunchAddress,
      cruncherAddress
    );
    const claimRecord = claimRecordAccountAndAddress.account;

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const claimableCheckpoints = checkpoints.filter(
      (checkpoint) => checkpoint.index > claimRecord.checkpointIndex
    );

    const cruncherIndex = crunchAccountService.getCruncherIndexInCrunch(crunch, cruncherAddress);

    return claimableCheckpoints.map((checkpoint) => ({
      amount: checkpoint.prizes
        .filter((prize) => prize.cruncherIndex === cruncherIndex)
        .reduce((acc, prize) => acc + Number(prize.prize), 0),
      timestamp: Number(checkpoint.timestamp.toNumber()),
      checkpointIndex: Number(checkpoint.index),
      crunchAddress,
      crunchName,
    }));
  }

  async function claimCheckpoint(claimableCheckpoint: ClaimableCheckpoint): Promise<string> {
    const config = await crunchAccountService.getCoordinatorConfig();
    const checkpointAddress = crunchAccountService.getCheckpointAddress(
      claimableCheckpoint.crunchAddress,
      claimableCheckpoint.checkpointIndex
    );
    const checkpoint = await crunchAccountService.getCheckpoint(checkpointAddress);
    const crunch = await crunchAccountService.getCrunch(claimableCheckpoint.crunchAddress);
    const wallet = getProgram().provider.wallet;
    const cruncher = await getCruncher(wallet.publicKey);
    const cruncherAddress = cruncher.address;

    logger.info("checkpointAddress:: ", checkpointAddress.toBase58(), checkpoint);
    const cruncherIndex = crunchAccountService.getCruncherIndexInCrunch(crunch, cruncherAddress);
    const prizesInCheckpoint = checkpoint.prizes.filter(
      (prize) => prize.cruncherIndex === cruncherIndex
    );

    const amountToClaim = prizesInCheckpoint.reduce((acc, prize) => acc + Number(prize.prize), 0);
    const rewardVault = await getAccount(program.provider.connection, crunch.rewardVault);
    logger.info("rewardVault and toClaim:: ", rewardVault.amount, amountToClaim);
    if (amountToClaim > Number(rewardVault.amount)) {
      throw new Error(
        `Reward vault does not have enough funds, amountToClaim: ${amountToClaim}, rewardVault: ${rewardVault.amount}`
      );
    }

    // get the token account for the cruncher that is already created in the payout checkpoint initialize
    const cruncherTokenAccountAddress = await getAssociatedTokenAddressSync(
      config.usdcMint,
      cruncher.account.wallet,
      true,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );

    logger.info(
      "claimCheckpoint:: cruncherTokenAccountAddress",
      cruncher.address.toBase58(),
      cruncherTokenAccountAddress.toBase58(),
      config.usdcMint.toBase58()
    );

    const checkpointPda = crunchAccountService.getCheckpointAddress(
      claimableCheckpoint.crunchAddress,
      claimableCheckpoint.checkpointIndex
    );

    const transaction = await program.methods
      .checkpointClaim(
        claimableCheckpoint.crunchName,
        claimableCheckpoint.checkpointIndex.toString()
      )
      .accounts({
        payer: CRUNCH_FEE_RELAYER_WALLET,
        cruncherWalletAta: cruncherTokenAccountAddress,
        usdcMint: config.usdcMint,
        checkpoint: checkpointPda,
      })
      .transaction();

    return useCrunchFeeRelayerWallet(transaction);
  }

  return {
    getProgram,
    getRegisteredCruncher,
    getAccountService,
    getCruncherModels,
    createCruncher,
    addOrUpdateModel,
    registerCruncher,
    addModel,
    updateModel,
    useCrunchFeeRelayerWallet,
    getClaimableCheckpoints,
    claimCheckpoint,
  };
};
