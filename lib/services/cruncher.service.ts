import { AnchorProvider, Program } from "@coral-xyz/anchor";

import { PublicKey, Transaction } from "@solana/web3.js";

import log from "loglevel";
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

export type CruncherService = {
  getProgram: () => Program<Coordinator>;
  getAccountService: () => CrunchAccountService;
  getRegisteredCruncher: (
    wallet: PublicKey,
    crunchAddress: PublicKey,
  ) => Promise<AccountWithAddress<CruncherAccount>>;
  createCruncher: (name: string) => Promise<string>;
  registerCruncher: (crunchAddress: PublicKey, name: string) => Promise<string>;
  addOrUpdateModel: (
    crunchAddress: PublicKey,
    modelId: string,
    signature: string,
    submissionId: string,
    resourceId: string,
    hardwareType: HardwareType,
    desiredState: DesiredState,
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
    },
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
    },
  ) => Promise<string>;
  getCruncherModels: (
    wallet: PublicKey,
    crunchAddress: PublicKey,
  ) => Promise<CruncherModelWithDesiredState[]>;
  CruncherServiceDoesNotExistError: typeof CruncherServiceDoesNotExistError;
  CruncherServiceNotRegisteredError: typeof CruncherServiceNotRegisteredError;
};

type CruncherContext = {
  program: Program<Coordinator>;
  CRUNCH_DAO_WALLET: PublicKey;
  remoteSigner: (tx: string) => { signedTransaction: string };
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

export const CruncherServiceWithContext = function (
  context: CruncherContext,
): CruncherService {
  const { program, CRUNCH_DAO_WALLET, remoteSigner } = context;

  const crunchAccountService = CrunchAccountServiceWithContext({
    program,
  });

  const getProgram = () => program;
  const getAccountService = () => crunchAccountService;

  async function getCruncherModels(
    wallet: PublicKey,
    crunchAddress: PublicKey,
  ): Promise<CruncherModelWithDesiredState[]> {
    const cruncherWithAddress = await getRegisteredCruncher(
      wallet,
      crunchAddress,
    );

    const crunch = await getAccountService().getCrunch(crunchAddress);

    const allCrunchers = crunch.crunchers;

    const currentCruncherIndex = allCrunchers.findIndex((c) =>
      c.equals(cruncherWithAddress.address),
    );

    if (currentCruncherIndex === -1) {
      throw new Error("Cruncher not found in the list of crunchers");
    }

    const crunchModels =
      await getAccountService().getCrunchModels(crunchAddress);

    const cruncherModelForCruncher = crunchModels.account.models.filter(
      (model) => {
        return model.cruncherIndex === currentCruncherIndex;
      },
    );

    const cruncherModelKeys = cruncherModelForCruncher.map(
      (model) => model.modelKey,
    );

    const cruncherModels =
      await program.account.model.fetchMultiple(cruncherModelKeys);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const modelsDict: { [key: string]: any } = {};

    cruncherModelKeys.forEach((key, index) => {
      modelsDict[key.toBase58()] = cruncherModels[index];
    });

    const cruncherModelsWithState = cruncherModelForCruncher.map(
      (crunchModel) => {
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
      },
    );

    return cruncherModelsWithState;
  }

  async function getCruncher(
    wallet: PublicKey,
  ): Promise<AccountWithAddress<CruncherAccount>> {
    try {
      return await crunchAccountService.getCruncher(wallet);
    } catch (e) {
      log.error("cruncher not found", e);
      if (e instanceof Error && e.message.includes("Account does not exist")) {
        throw new CruncherServiceDoesNotExistError(
          "Cruncher does not exist, create one first",
        );
      }
      throw e;
    }
  }

  async function getRegisteredCruncher(
    wallet: PublicKey,
    crunchAddress: PublicKey,
  ): Promise<AccountWithAddress<CruncherAccount>> {
    const cruncher = await getCruncher(wallet);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const cruncherKey = crunch.crunchers.find(
      (c) => cruncher.address.toBase58() == c.toBase58(),
    );
    if (cruncherKey == undefined) {
      throw new CruncherServiceNotRegisteredError(
        `Cruncher not registered with key ${wallet.toBase58()} for crunch ${crunchAddress.toBase58()}, register with the crunch first`,
      );
    }
    return cruncher;
  }

  async function createCruncher(name: string): Promise<string> {
    const maxCruncherNameLength = getConstantIntValue(
      program,
      "maxCruncherNameLength",
    );
    if (name.length > maxCruncherNameLength) {
      throw new Error(
        `Cruncher name can be maximal ${maxCruncherNameLength} characters`,
      );
    }
    log.info("createCruncher::", name);
    let createCruncherTx;
    if (CRUNCH_DAO_WALLET) {
      const transaction = await program.methods
        .createCruncher(name)
        .accounts({
          payer: CRUNCH_DAO_WALLET,
        })
        .transaction();
      const provider = getProgram().provider as AnchorProvider;
      const { blockhash } = await provider.connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = CRUNCH_DAO_WALLET;

      const wireTransaction = transaction.serialize({
        requireAllSignatures: false, // Allows unsigned transactions to be serialized
        verifySignatures: false,
      });

      const response = remoteSigner(wireTransaction.toString("base64"));
      const data = response as { signedTransaction: string };
      console.log("data", data);

      const txOut = Transaction.from(
        Buffer.from(data.signedTransaction, "base64"),
      );

      createCruncherTx = await provider.sendAndConfirm(txOut);
    } else {
      createCruncherTx = await program.methods
        .createCruncher(name)
        .accounts({
          payer: CRUNCH_DAO_WALLET,
        })
        .rpc();
    }
    log.info("created cruncher in tx", createCruncherTx);
    return createCruncherTx;
  }

  async function registerCruncher(
    crunchAddress: PublicKey,
    name: string,
  ): Promise<string> {
    const maxCruncherNameLength = getConstantIntValue(
      program,
      "maxCruncherNameLength",
    );
    if (name.length > maxCruncherNameLength) {
      throw new Error(
        `Cruncher name can be maximal ${maxCruncherNameLength} characters`,
      );
    }
    let registerCruncherTx;
    if (CRUNCH_DAO_WALLET) {
      const transaction = await program.methods
        .registerCruncher(name)
        .accounts({
          crunch: crunchAddress,
        })
        .transaction();

      const provider = getProgram().provider as AnchorProvider;
      const { blockhash } = await provider.connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = CRUNCH_DAO_WALLET;

      const wireTransaction = transaction.serialize({
        requireAllSignatures: false, // Allows unsigned transactions to be serialized
        verifySignatures: false,
      });

      const response = remoteSigner(wireTransaction.toString("base64"));
      const data = response as { signedTransaction: string };
      console.log("data", data);

      const txOut = Transaction.from(
        Buffer.from(data.signedTransaction, "base64"),
      );

      registerCruncherTx = await provider.sendAndConfirm(txOut);
    } else {
      registerCruncherTx = await program.methods
        .registerCruncher(name)
        .accounts({
          crunch: crunchAddress,
        })
        .rpc();
    }

    return registerCruncherTx;
  }

  async function addOrUpdateModel(
    crunchAddress: PublicKey,
    modelId: string,
    signature: string,
    resourceId: string,
    submissionId: string,
    hardwareType: HardwareType,
    desiredState: DesiredState,
  ) {
    // Todo: fix the getModel function to check if the model exists
    const model = await getAccountService().getModel(crunchAddress, modelId);

    if (model?.account) {
      return await updateModel(crunchAddress, modelId, signature, {
        submissionId,
        resourceId,
        desiredState,
        hardwareType,
      });
    } else {
      return await addModel(crunchAddress, modelId, signature, {
        submissionId,
        resourceId,
        desiredState,
        hardwareType,
      });
    }
  }

  const checkModelFieldsLength = (fields: string[]) => {
    const maxModelFieldLength = getConstantIntValue(
      program,
      "maxModelFieldLength",
    );
    if (fields.some((field) => field && field.length > maxModelFieldLength)) {
      throw new Error(
        `Model field can be maximal ${maxModelFieldLength} characters`,
      );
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
    },
  ): Promise<string> {
    const { submissionId, resourceId, desiredState, hardwareType } =
      createModelData;

    checkModelFieldsLength([modelId, resourceId, submissionId]);

    return await program.methods
      .addModel(
        modelId,
        signature,
        submissionId,
        resourceId,
        hardwareType,
        desiredState,
      )
      .accounts({
        crunch: crunchAddress,
      })
      .rpc();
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
    },
  ): Promise<string> {
    const { submissionId, resourceId, desiredState, hardwareType } =
      updateModelData;
    log.info("updateModel:: ", modelId, submissionId, resourceId, desiredState);

    checkModelFieldsLength([resourceId, submissionId]);

    return await program.methods
      .updateModel(
        modelId,
        signature,
        submissionId,
        resourceId,
        hardwareType,
        desiredState,
      )
      .accounts({
        crunch: crunchAddress,
      })
      .rpc();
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
    CruncherServiceDoesNotExistError,
    CruncherServiceNotRegisteredError,
  };
};
