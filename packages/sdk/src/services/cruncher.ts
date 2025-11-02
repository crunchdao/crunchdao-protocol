import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { Commitment, ComputeBudgetProgram, PublicKey, Transaction } from "@solana/web3.js";
import {
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { Coordinator } from "@crunchdao/programs";
import { DesiredState, HardwareType } from "./crunch";
import { CrunchAccountService, CrunchAccountServiceWithContext } from "./crunch-account";
import {
  log,
  waitForConfirmation,
  isAccountDoesNotExistError,
  getConstantIntValue,
} from "../utils";
import { AccountWithAddress, CruncherAccount, CruncherModelWithDesiredState } from "../types";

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
  registerCruncher: (crunchAddress: PublicKey, name: string) => Promise<string>;
  getClaimableCheckpoints: (crunchAddress: PublicKey) => Promise<ClaimableCheckpoint[]>;
  claimCheckpoints: (crunchAddress: PublicKey) => Promise<string>;
  claimAllCheckpoints: () => Promise<Map<string, string>>;
  claimNextCheckpoint: (
    crunchAddress: PublicKey,
    claimProgress: (commitment: Commitment) => void
  ) => Promise<{
    prizeAmount: number;
    checkpointIndex: number;
    lastCheckpointIndex: number;
    signature: string;
  }>;
  getAllClaimableCheckpoints: () => Promise<Map<string, ClaimableCheckpoint[]>>;
  addOrUpdateModel: (
    crunchAddress: PublicKey,
    modelId: string,
    signature: string,
    modelData: {
      submissionId: string | null;
      resourceId: string | null;
      desiredState: DesiredState | null;
      hardwareType: HardwareType | null;
      metadata?: any | null;
    }
  ) => Promise<string>;
  addModel: (
    crunchAddress: PublicKey,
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
    crunchAddress: PublicKey,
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

    const cruncherRegistrations = await getAccountService().getCruncherRegistrations(
      cruncherWithAddress.address
    );
    const registration = cruncherRegistrations.account.registrations.find((entry) =>
      entry.crunch.equals(crunchAddress)
    );

    if (!registration) {
      throw new Error("Cruncher not registered for the requested crunch");
    }

    const currentCruncherIndex = registration.index;

    const crunchModels = await getAccountService().getCrunchModels(crunchAddress);

    const cruncherModelForCruncher = crunchModels.account.models.filter((model) => {
      return model.cruncherIndex === currentCruncherIndex;
    });

    const cruncherModelKeys = cruncherModelForCruncher.map((model) => model.modelKey);

    const cruncherModels = await program.account.model.fetchMultiple(cruncherModelKeys);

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
      log.error("cruncher not found", e);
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
    let cruncherRegistrations;
    try {
      cruncherRegistrations = await crunchAccountService.getCruncherRegistrations(cruncher.address);
    } catch (e) {
      if (isAccountDoesNotExistError(e)) {
        throw new CruncherServiceNotRegisteredError(
          `Cruncher not registered with key ${wallet.toBase58()} for crunch ${crunchAddress.toBase58()}, register with the crunch first`
        );
      }
      throw e;
    }

    const registration = cruncherRegistrations.account.registrations.find(
      (entry) => entry.crunch.toBase58() === crunchAddress.toBase58()
    );

    if (!registration) {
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
      log.debug("transaction before serialize", transaction);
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
    log.info("createCruncher::", name);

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

  async function registerCruncher(crunchAddress: PublicKey, name: string): Promise<string> {
    const maxCruncherNameLength = getConstantIntValue(program, "maxCruncherNameLength");
    if (name.length > maxCruncherNameLength) {
      throw new Error(`Cruncher name can be maximal ${maxCruncherNameLength} characters`);
    }

    const provider = getProgram().provider as AnchorProvider;
    const payer = CRUNCH_FEE_RELAYER_WALLET || provider.wallet.publicKey;

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const cruncherAddress = crunchAccountService.getCruncherAddress(provider.wallet.publicKey);
    const cruncherRegistrationsAddress =
      crunchAccountService.getCruncherRegistrationsAddress(cruncherAddress);

    const transaction = await program.methods
      .registerCruncher(crunch.name, name)
      .accounts({
        payer,
        cruncherRegistrations: cruncherRegistrationsAddress,
      })
      .transaction();
    return useCrunchFeeRelayerWallet(transaction);
  }

  async function addOrUpdateModel(
    crunchAddress: PublicKey,
    modelId: string,
    signature: string,
    modelData: {
      submissionId: string | null;
      resourceId: string | null;
      desiredState: DesiredState | null;
      hardwareType: HardwareType | null;
      metadata?: any | null;
    }
  ) {
    const { submissionId, resourceId, desiredState, hardwareType, metadata } = modelData;

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const provider = getProgram().provider as AnchorProvider;
    const cruncherAddress = crunchAccountService.getCruncherAddress(provider.wallet.publicKey);
    const cruncherRegistrationsAddress =
      crunchAccountService.getCruncherRegistrationsAddress(cruncherAddress);

    const transaction = await program.methods
      .addOrUpdateModel(
        crunch.name,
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
          CRUNCH_FEE_RELAYER_WALLET || provider.wallet.publicKey,
        cruncherRegistrations: cruncherRegistrationsAddress,
      })
      .transaction();

    return useCrunchFeeRelayerWallet(transaction);
  }

  const checkModelFieldsLength = (fields: string[]) => {
    const maxModelFieldLength = getConstantIntValue(program, "maxModelFieldLength");
    if (fields.some((field) => field && field.length > maxModelFieldLength)) {
      throw new Error(`Model field can be maximal ${maxModelFieldLength} characters`);
    }
  };

  async function addModel(
    crunchAddress: PublicKey,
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

    return addOrUpdateModel(crunchAddress, modelId, signature, {
      submissionId,
      resourceId,
      desiredState,
      hardwareType,
      metadata,
    });
  }

  async function updateModel(
    crunchAddress: PublicKey,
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
    log.info("updateModel:: ", modelId, submissionId, resourceId, desiredState);

    checkModelFieldsLength([resourceId as string, submissionId as string]);

    return addOrUpdateModel(crunchAddress, modelId, signature, {
      submissionId,
      resourceId,
      desiredState,
      hardwareType,
      metadata,
    });
  }

  async function getClaimableCheckpoints(crunchAddress: PublicKey): Promise<ClaimableCheckpoint[]> {
    const provider = getProgram().provider as AnchorProvider;
    const walletPublicKey = provider.wallet.publicKey;
    const cruncherAddress = crunchAccountService.getCruncherAddress(walletPublicKey);

    const checkpoints = await crunchAccountService.getCheckpointsForCrunch(crunchAddress);

    const claimRecordAccountAndAddress = await crunchAccountService.getPayoutClaimRecordForCruncher(
      crunchAddress,
      cruncherAddress
    );
    const claimRecord = claimRecordAccountAndAddress.account;

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    let registration;
    try {
      const cruncherRegistrations = await crunchAccountService.getCruncherRegistrations(
        cruncherAddress
      );
      registration = cruncherRegistrations.account.registrations.find((entry) =>
        entry.crunch.equals(crunchAddress)
      );
    } catch (e) {
      if (isAccountDoesNotExistError(e)) {
        return [];
      }
      throw e;
    }
    if (!registration) {
      return [];
    }

    const claimableCheckpoints = checkpoints.filter(
      (checkpoint) => checkpoint.account.index > claimRecord.checkpointIndex
    );

    const cruncherIndex = registration.index;

    return claimableCheckpoints.map((checkpoint) => ({
      amount: checkpoint.account.prizes
        .filter((prize) => prize.cruncherIndex === cruncherIndex)
        .reduce((acc, prize) => acc + Number(prize.prize), 0),
      currency: "USDC",
      timestamp: Number(checkpoint.account.timestamp.toNumber()),
      checkpointIndex: Number(checkpoint.account.index),
      checkpointAddress: checkpoint.address,
      crunchAddress,
      crunchName: crunch.name,
    }));
  }

  async function claimCheckpoints(crunchAddress: PublicKey): Promise<string> {
    const provider = getProgram().provider as AnchorProvider;
    const walletPublicKey = provider.wallet.publicKey;
    const cruncherAddress = crunchAccountService.getCruncherAddress(walletPublicKey);
    const cruncher = await getRegisteredCruncher(walletPublicKey, crunchAddress);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);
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

    log.info("claimCheckpoints:: ", checkpointsToClaimCount);

    const tx = new Transaction();
    for (let i = 0; i < checkpointsToClaimCount; i++) {
      const checkpointPda = crunchAccountService.getCheckpointAddress(
        crunchAddress,
        claimRecord.checkpointIndex + i + 1
      );

      log.info(
        "claimCheckpoint:: cruncherTokenAccountAddress",
        cruncher.address.toBase58(),
        cruncherTokenAccountAddress.toBase58(),
        config.usdcMint.toBase58()
      );

      tx.add(
        await program.methods
          .checkpointClaim(crunch.name)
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
    crunchAddress: PublicKey,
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
    const cruncher = await getRegisteredCruncher(walletPublicKey, crunchAddress);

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
      .checkpointClaim(crunch.name)
      .accounts({
        payer:
          CRUNCH_FEE_RELAYER_WALLET || (getProgram().provider as AnchorProvider).wallet.publicKey,
        cruncherWalletAta: cruncherTokenAccountAddress,
        usdcMint: config.usdcMint,
        checkpoint: checkpointPda,
      })
      .transaction();

    const checkpoint = await crunchAccountService.getCheckpoint(checkpointPda);
    const cruncherRegistrations = await crunchAccountService.getCruncherRegistrations(
      cruncherAddress
    );
    const registration = cruncherRegistrations.account.registrations.find((entry) =>
      entry.crunch.equals(crunchAddress)
    );
    if (!registration) {
      throw new Error("Cruncher not registered for the requested crunch");
    }
    const cruncherIndex = registration.index;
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
    callback: (crunchAddress: PublicKey) => Promise<any>
  ): Promise<Map<string, any>> {
    const provider = getProgram().provider as AnchorProvider;
    const walletPublicKey = provider.wallet.publicKey;
    const cruncherAddress = crunchAccountService.getCruncherAddress(walletPublicKey);

    const crunches = await getProgram().account.crunch.all();
    const crunchResults = new Map<string, any>();

    let cruncherRegistrations;
    try {
      cruncherRegistrations = await getAccountService().getCruncherRegistrations(cruncherAddress);
    } catch (e) {
      if (isAccountDoesNotExistError(e)) {
        return crunchResults;
      }
      throw e;
    }
    for (const crunch of crunches) {
      const registration = cruncherRegistrations.account.registrations.find((entry) =>
        entry.crunch.equals(crunch.publicKey)
      );

      if (crunch.account.state.drained != undefined) {
        //crunch is drained, money is gone
        continue;
      }

      if (!registration) {
        //user is not registered for this crunch
        continue;
      }

      crunchResults.set(crunch.account.name, await callback(crunch.publicKey));
    }

    return crunchResults;
  }

  async function getAllClaimableCheckpoints(): Promise<Map<string, ClaimableCheckpoint[]>> {
    return await iterateOverAllClaimableCrunches(async (crunchAddress) => {
      return await getClaimableCheckpoints(crunchAddress);
    });
  }

  async function claimAllCheckpoints(): Promise<Map<string, string>> {
    return await iterateOverAllClaimableCrunches(async (crunchAddress) => {
      return await claimCheckpoints(crunchAddress);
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
    updateModel,
    useCrunchFeeRelayerWallet,
    getClaimableCheckpoints,
    claimCheckpoints,
    claimAllCheckpoints,
    getAllClaimableCheckpoints,
    claimNextCheckpoint,
  };
};
