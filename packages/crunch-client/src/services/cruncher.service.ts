import { AnchorProvider, Program } from "@coral-xyz/anchor";
import * as anchor from "@coral-xyz/anchor";
import { Coordinator } from "@crunchdao/programs";
import { Commitment, ComputeBudgetProgram, PublicKey, Transaction } from "@solana/web3.js";
import logger from "@crunchdao/shared-cli/utils/logging";
import { getConstantIntValue } from "@crunchdao/shared-cli/utils/idlutils";
import { isAccountDoesNotExistError } from "@crunchdao/shared-cli/utils/common";
import { waitForConfirmation } from "../utils/waitForConfirmation";
import {
  CrunchAccountService,
  CrunchAccountServiceWithContext,
  CruncherAccount,
} from "./crunch.account.service";

import { AccountWithAddress, CruncherModelWithDesiredState } from "./types";

export type HardwareType = "GPU" | "CPU";
export type DesiredState = "START" | "STOP";

import {
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
const MOST_STRICT_COMMITMENT = "finalized";

const COMMITMENT_PROGRESS: Commitment[] = ["processed", "confirmed", "finalized"];

type ClaimableCheckpoint = {
  amount: number;
  currency: string;
  timestamp: number;
  checkpointIndex: number;
  checkpointAddress: PublicKey;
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
  claimCheckpoints: (crunchName: string) => Promise<string>;
  claimAllCheckpoints: () => Promise<Map<string, string>>;
  claimNextCheckpoint: (
    crunchName: string,
    claimProgress: (commitment: Commitment) => void
  ) => Promise<{
    prizeAmount: number;
    checkpointIndex: number;
    lastCheckpointIndex: number;
    signature: string;
  }>;
  getAllClaimableCheckpoints: () => Promise<Map<string, ClaimableCheckpoint[]>>;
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
  addModelPhala: (
    crunchName: string,
    appId: string,
    createModelData: {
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
  CRUNCH_FEE_RELAYER_WALLET?: PublicKey;
  remoteSigner?: (tx: Buffer) => Promise<{ signedTransaction: string }>;
  getPriorityFee: (program: Program<Coordinator>, tx: Transaction) => Promise<number>;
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

const MAX_CHECKPOINTS_TO_CLAIM_IN_ONE_TX = 5;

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
          .find((key) => (crunchModel.desiredState as Record<string, unknown>)[key])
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
      if (isAccountDoesNotExistError(e)) {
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

  async function useCrunchFeeRelayerWallet(transaction: Transaction, commitment?: Commitment) {
    if (context.getPriorityFee) {
      //add the compute budget program instruction to the beginning of the transaction
      const priorityFee = await context.getPriorityFee(program, transaction);
      if (priorityFee > 0) {
        transaction.instructions.unshift(
          ComputeBudgetProgram.setComputeUnitPrice({
            microLamports: priorityFee,
          })
        );
      }
    }

    const provider = getProgram().provider as AnchorProvider;
    const { blockhash } = await provider.connection.getLatestBlockhash("finalized");
    transaction.recentBlockhash = blockhash;

    // If fee relayer is available, use it; otherwise use wallet directly
    if (CRUNCH_FEE_RELAYER_WALLET && remoteSigner) {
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

      await waitForConfirmation(signature, provider.connection, { commitment });

      return signature;
    } else {
      // Use wallet as fee payer directly
      transaction.feePayer = provider.wallet.publicKey;
      const signedTx = await provider.wallet.signTransaction(transaction);
      const signature = await provider.connection.sendRawTransaction(signedTx.serialize());
      await waitForConfirmation(signature, provider.connection, { commitment });
      return signature;
    }
  }

  async function createCruncher(name: string): Promise<string> {
    const maxCruncherNameLength = getConstantIntValue(program, "maxCruncherNameLength");
    if (name.length > maxCruncherNameLength) {
      throw new Error(`Cruncher name can be maximal ${maxCruncherNameLength} characters`);
    }
    logger.info("createCruncher::", name);

    const provider = getProgram().provider as AnchorProvider;
    const payer = CRUNCH_FEE_RELAYER_WALLET || provider.wallet.publicKey;

    const transaction = await program.methods
      .createCruncher(name)
      .accounts({
        payer,
      })
      .transaction();

    return useCrunchFeeRelayerWallet(transaction);
  }

  async function registerCruncher(crunchName: string, name: string): Promise<string> {
    const maxCruncherNameLength = getConstantIntValue(program, "maxCruncherNameLength");
    if (name.length > maxCruncherNameLength) {
      throw new Error(`Cruncher name can be maximal ${maxCruncherNameLength} characters`);
    }

    const provider = getProgram().provider as AnchorProvider;
    const payer = CRUNCH_FEE_RELAYER_WALLET || provider.wallet.publicKey;

    const transaction = await program.methods
      .registerCruncher(crunchName, name)
      .accounts({
        payer,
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
        payer:
          CRUNCH_FEE_RELAYER_WALLET || (getProgram().provider as AnchorProvider).wallet.publicKey,
      })
      .transaction();

    return useCrunchFeeRelayerWallet(transaction);
  }

  async function addModelPhala(
    crunchName: string,
    appId: string,
    metadata?: any | null
  ): Promise<string> {
    const transaction = await program.methods
      .addModelPhala(crunchName, appId, metadata ? Buffer.from(JSON.stringify(metadata)) : null)
      .accounts({
        payer:
          CRUNCH_FEE_RELAYER_WALLET || (getProgram().provider as AnchorProvider).wallet.publicKey,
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

    if (!resourceId || !submissionId) {
      throw new Error("resourceId and submissionId must not be empty");
    }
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
    const walletPublicKey = provider.wallet.publicKey;
    const cruncherAddress = crunchAccountService.getCruncherAddress(walletPublicKey);
    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    const checkpoints = await crunchAccountService.getCheckpointsForCrunch(crunchAddress);

    const claimRecordAccountAndAddress = await crunchAccountService.getPayoutClaimRecordForCruncher(
      crunchAddress,
      cruncherAddress
    );
    const claimRecord = claimRecordAccountAndAddress.account;

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const claimableCheckpoints = checkpoints.filter(
      (checkpoint) => checkpoint.account.index > claimRecord.checkpointIndex
    );

    const cruncherIndex = crunchAccountService.getCruncherIndexInCrunch(crunch, cruncherAddress);

    return claimableCheckpoints.map((checkpoint) => ({
      amount: checkpoint.account.prizes
        .filter((prize) => prize.cruncherIndex === cruncherIndex)
        .reduce((acc, prize) => acc + Number(prize.prize), 0),
      currency: "USDC",
      timestamp: Number(checkpoint.account.timestamp.toNumber()),
      checkpointIndex: Number(checkpoint.account.index),
      checkpointAddress: checkpoint.address,
      crunchAddress,
      crunchName,
    }));
  }

  async function claimCheckpoints(crunchName: string): Promise<string> {
    const provider = getProgram().provider as AnchorProvider;
    const walletPublicKey = provider.wallet.publicKey;
    const cruncherAddress = crunchAccountService.getCruncherAddress(walletPublicKey);
    const cruncher = await getCruncher(walletPublicKey);

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const config = await crunchAccountService.getCoordinatorConfig();

    const claimRecordAccountAndAddress = await crunchAccountService.getPayoutClaimRecordForCruncher(
      crunchAddress,
      cruncherAddress
    );

    const claimRecord = claimRecordAccountAndAddress.account;

    const currentCheckpointIndex = await crunchAccountService.getCurrentCheckpoint(crunchAddress);

    if (!currentCheckpointIndex || !currentCheckpointIndex.account) {
      throw new Error("Current checkpoint index is null or undefined");
    }
    const checkpointsToClaimCount = Math.min(
      currentCheckpointIndex.account.index - claimRecord.checkpointIndex,
      MAX_CHECKPOINTS_TO_CLAIM_IN_ONE_TX
    );

    const cruncherTokenAccountAddress = getAssociatedTokenAddressSync(
      config.usdcMint,
      cruncher.account.wallet,
      true,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );

    logger.info("claimCheckpoints:: ", checkpointsToClaimCount);

    const tx = new anchor.web3.Transaction();
    for (let i = 0; i < checkpointsToClaimCount; i++) {
      const checkpointPda = crunchAccountService.getCheckpointAddress(
        crunchAddress,
        claimRecord.checkpointIndex + i + 1
      );

      logger.info(
        "claimCheckpoint:: cruncherTokenAccountAddress",
        cruncher.address.toBase58(),
        cruncherTokenAccountAddress.toBase58(),
        config.usdcMint.toBase58()
      );

      tx.add(
        await program.methods
          .checkpointClaim(crunchName)
          .accounts({
            payer:
              CRUNCH_FEE_RELAYER_WALLET ||
              (getProgram().provider as AnchorProvider).wallet.publicKey,
            cruncherWalletAta: cruncherTokenAccountAddress,
            usdcMint: config.usdcMint,
            checkpoint: checkpointPda,
          })
          .instruction()
      );
    }

    return useCrunchFeeRelayerWallet(tx);
  }

  async function claimNextCheckpoint(
    crunchName: string,
    claimProgress: (commitment: Commitment, { prizeAmount }: { prizeAmount: number }) => void
  ): Promise<{
    prizeAmount: number;
    checkpointIndex: number;
    lastCheckpointIndex: number;
    signature: string;
  }> {
    const provider = getProgram().provider as AnchorProvider;
    const walletPublicKey = provider.wallet.publicKey;
    const cruncherAddress = crunchAccountService.getCruncherAddress(walletPublicKey);
    const cruncher = await getCruncher(walletPublicKey);

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const config = await crunchAccountService.getCoordinatorConfig();
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const claimRecordAccountAndAddress = await crunchAccountService.getPayoutClaimRecordForCruncher(
      crunchAddress,
      cruncherAddress,
      MOST_STRICT_COMMITMENT
    );

    const claimRecord = claimRecordAccountAndAddress.account;

    const checkpointPda = crunchAccountService.getCheckpointAddress(
      crunchAddress,
      claimRecord.checkpointIndex + 1
    );

    const cruncherTokenAccountAddress = getAssociatedTokenAddressSync(
      config.usdcMint,
      cruncher.account.wallet,
      true,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );

    const tx = await program.methods
      .checkpointClaim(crunchName)
      .accounts({
        payer:
          CRUNCH_FEE_RELAYER_WALLET || (getProgram().provider as AnchorProvider).wallet.publicKey,
        cruncherWalletAta: cruncherTokenAccountAddress,
        usdcMint: config.usdcMint,
        checkpoint: checkpointPda,
      })
      .transaction();

    const checkpoint = await crunchAccountService.getCheckpoint(checkpointPda);
    const cruncherIndex = crunchAccountService.getCruncherIndexInCrunch(crunch, cruncherAddress);
    const prizeAmount = Number(
      checkpoint.prizes.find((prize) => prize.cruncherIndex === cruncherIndex)?.prize
    );

    const signature = await useCrunchFeeRelayerWallet(tx, COMMITMENT_PROGRESS[0]);
    claimProgress(COMMITMENT_PROGRESS[0], { prizeAmount });
    for (const commitment of COMMITMENT_PROGRESS.slice(1)) {
      await waitForConfirmation(signature, (program.provider as AnchorProvider).connection, {
        timeoutMs: 60000,
        commitment,
      });
      claimProgress(commitment, { prizeAmount });
    }
    const currentCheckpoint = await crunchAccountService.getCurrentCheckpoint(crunchAddress);

    if (!currentCheckpoint || !currentCheckpoint.account) {
      throw new Error("Current checkpoint is null or undefined");
    }

    return {
      checkpointIndex: claimRecord.checkpointIndex + 1,
      lastCheckpointIndex: currentCheckpoint.account.index,
      prizeAmount: prizeAmount,
      signature,
    };
  }

  async function iterateOverAllClaimableCrunches(
    callback: (crunchName: string) => Promise<any>
  ): Promise<Map<string, any>> {
    const provider = getProgram().provider as AnchorProvider;
    const walletPublicKey = provider.wallet.publicKey;
    const cruncherAddress = crunchAccountService.getCruncherAddress(walletPublicKey);

    const crunches = await getProgram().account.crunch.all();

    const crunchResults = new Map<string, any>();
    for (const crunch of crunches) {
      const cruncherIndex = crunchAccountService.getCruncherIndexInCrunch(
        crunch.account,
        cruncherAddress
      );

      if (crunch.account.state.drained != undefined) {
        //crunch is drained, money is gone
        continue;
      }

      if (cruncherIndex === -1) {
        //user is not registered for this crunch
        continue;
      }

      crunchResults.set(crunch.account.name, await callback(crunch.account.name));
    }

    return crunchResults;
  }

  async function getAllClaimableCheckpoints(): Promise<Map<string, ClaimableCheckpoint[]>> {
    return await iterateOverAllClaimableCrunches(async (crunchName) => {
      return await getClaimableCheckpoints(crunchName);
    });
  }

  async function claimAllCheckpoints(): Promise<Map<string, string>> {
    return await iterateOverAllClaimableCrunches(async (crunchName) => {
      return await claimCheckpoints(crunchName);
    });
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
    addModelPhala,
    updateModel,
    useCrunchFeeRelayerWallet,
    getClaimableCheckpoints,
    claimCheckpoints,
    claimAllCheckpoints,
    getAllClaimableCheckpoints,
    claimNextCheckpoint,
  };
};
