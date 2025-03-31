//contains all accounts/pdas for the crunch program
import { Program, IdlAccounts } from "@coral-xyz/anchor";

import { PublicKey } from "@solana/web3.js";

const SEED_CONFIG = "config";
const SEED_CRUNCH = "crunch";
const SEED_CRUNCHER = "cruncher";
const SEED_COORDINATOR = "coordinator";
const SEED_MODEL = "model";
const SEED_CRUNCH_MODELS = "crunch_models";
const SEED_PAYOUT_CHECKPOINT = "payout_checkpoint";
const SEED_PAYOUT_CHECKPOINT_CLAIM_RECORD = "payout_checkpoint_claim_record";

import log from "loglevel";

import { Coordinator } from "../../target/types/coordinator";
import { AccountWithAddress } from "./types";
import { bs58 } from "@coral-xyz/anchor/dist/cjs/utils/bytes";

export type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];
export type CrunchAccount = IdlAccounts<Coordinator>["crunch"];
export type CruncherAccount = IdlAccounts<Coordinator>["cruncher"];
export type ModelAccount = IdlAccounts<Coordinator>["model"];
export type CrunchModelsAccount = IdlAccounts<Coordinator>["crunchModels"];
export type Checkpoint = IdlAccounts<Coordinator>["checkpoint"];
export type CheckpointClaimRecord = IdlAccounts<Coordinator>["checkpointClaimRecord"];

type CrunchAccountServiceContext = {
  program: Program<Coordinator>;
};

export type CrunchAccountService = {
  getCoordinatorConfigAddress: () => PublicKey;
  getCoordinatorConfig: () => Promise<CoordinatorConfig>;
  getCrunchAddress: (coordinator: PublicKey, name: string) => PublicKey;
  getCrunch: (crunchAddress: PublicKey) => Promise<CrunchAccount>;
  getCruncherAddress: (wallet: PublicKey) => PublicKey;
  getCoordinatorAddress: (wallet: PublicKey) => PublicKey;
  getCruncher: (wallet: PublicKey) => Promise<AccountWithAddress<CruncherAccount>>;
  getModelAddress: (cruncher: PublicKey, modelId: string) => PublicKey;
  getModel: (cruncher: PublicKey, modelId: string) => Promise<AccountWithAddress<ModelAccount>>;
  getCrunchModelsAddress: (crunch: PublicKey) => PublicKey;
  getCrunchModels: (crunch: PublicKey) => Promise<AccountWithAddress<CrunchModelsAccount>>;
  getPayoutCheckpointAddress: (crunchAddress: PublicKey, checkpointIndex: number) => PublicKey;
  getCheckpointsForCrunch: (crunchAddress: PublicKey) => Promise<Checkpoint[]>;
  getCurrentPayoutCheckpoint: (crunchAddress: PublicKey) => Promise<AccountWithAddress<Checkpoint>>;
  getPayoutClaimRecordForCruncher: (
    crunchAddress: PublicKey,
    cruncherAddress: PublicKey
  ) => Promise<AccountWithAddress<CheckpointClaimRecord>>;
  getCruncherIndexInCrunch: (crunch: CrunchAccount, cruncherAddress: PublicKey) => number;
};

export const CrunchAccountServiceWithContext = function (
  context: CrunchAccountServiceContext
): CrunchAccountService {
  const program = context.program;

  const getCrunchAddress = (coordinator: PublicKey, name: string): PublicKey => {
    return PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_CRUNCH), coordinator.toBuffer(), Buffer.from(name)],
      program.programId
    )[0];
  };

  const getCoordinatorAddress = (wallet: PublicKey): PublicKey => {
    return PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_COORDINATOR), wallet.toBuffer()],
      program.programId
    )[0];
  };

  async function getCrunch(crunchAddress: PublicKey): Promise<CrunchAccount> {
    return await program.account.crunch.fetch(crunchAddress);
  }

  const getCoordinatorConfigAddress = (): PublicKey => {
    return PublicKey.findProgramAddressSync([Buffer.from(SEED_CONFIG)], program.programId)[0];
  };

  const getCoordinatorConfig = async () => {
    const address = getCoordinatorConfigAddress();
    return await program.account.coordinatorConfig.fetch(address);
  };

  const getCruncherAddress = (wallet: PublicKey): PublicKey => {
    const [cruncherAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_CRUNCHER), wallet.toBuffer()],
      program.programId
    );
    return cruncherAddress;
  };

  const getCruncher = async (wallet: PublicKey): Promise<AccountWithAddress<CruncherAccount>> => {
    const cruncherAddress = getCruncherAddress(wallet);

    return {
      address: cruncherAddress,
      account: await program.account.cruncher.fetch(cruncherAddress),
    };
  };

  const getModelAddress = (cruncher: PublicKey, modelId: string): PublicKey => {
    return PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_MODEL), cruncher.toBuffer(), Buffer.from(modelId)],
      program.programId
    )[0];
  };

  const getModel = async (
    cruncher: PublicKey,
    modelId: string
  ): Promise<AccountWithAddress<ModelAccount>> => {
    const modelAddress = getModelAddress(cruncher, modelId);
    return {
      address: modelAddress,
      account: await program.account.model.fetchNullable(modelAddress),
    };
  };

  const getCrunchModelsAddress = (crunch: PublicKey): PublicKey => {
    return PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_CRUNCH_MODELS), crunch.toBuffer()],
      program.programId
    )[0];
  };

  const getCrunchModels = async (
    crunch: PublicKey
  ): Promise<AccountWithAddress<CrunchModelsAccount>> => {
    const crunchModelsAddress = getCrunchModelsAddress(crunch);
    return {
      address: crunchModelsAddress,
      account: await program.account.crunchModels.fetch(crunchModelsAddress),
    };
  };

  const getPayoutCheckpointAddress = (
    crunchAddress: PublicKey,
    checkpointIndex: number
  ): PublicKey => {
    return PublicKey.findProgramAddressSync(
      [
        Buffer.from(SEED_PAYOUT_CHECKPOINT),
        crunchAddress.toBuffer(),
        Buffer.from(checkpointIndex.toString()),
      ],
      program.programId
    )[0];
  };

  const getCurrentPayoutCheckpoint = async (
    crunchAddress: PublicKey
  ): Promise<AccountWithAddress<Checkpoint | null>> => {
    const crunch = await getCrunch(crunchAddress);
    log.info("getting current payout checkpoint by index", crunch.lastPayoutCheckpointIndex);
    const checkpointAddress = getPayoutCheckpointAddress(
      crunchAddress,
      crunch.lastPayoutCheckpointIndex
    );
    try {
      return {
        address: checkpointAddress,
        account: await program.account.checkpoint.fetch(checkpointAddress),
      };
    } catch (e) {
      log.error("Error fetching payout checkpoint", e);
      //assume the checkpoint does not exist
      if (e instanceof Error && e.message.includes("Account does not exist")) {
        return null;
      }
      throw e;
    }
  };

  const getCheckpointsForCrunch = async (crunchAddress: PublicKey): Promise<Checkpoint[]> => {
    const checkpoints = await program.account.checkpoint.all([
      {
        memcmp: {
          offset: 8 + 1, // Offset for the `crunch` field in the PayoutCheckpoint data
          bytes: bs58.encode(Buffer.from(crunchAddress.toBuffer())), // crunch: crunchAddress
        },
      },
    ]);
    return checkpoints.map((checkpoint) => checkpoint.account);
  };

  const getPayoutClaimRecordAddress = (
    crunchAddress: PublicKey,
    cruncherAddress: PublicKey
  ): PublicKey => {
    return PublicKey.findProgramAddressSync(
      [
        Buffer.from(SEED_PAYOUT_CHECKPOINT_CLAIM_RECORD),
        crunchAddress.toBuffer(),
        cruncherAddress.toBuffer(),
      ],
      program.programId
    )[0];
  };

  const getPayoutClaimRecordForCruncher = async (
    crunchAddress: PublicKey,
    cruncherAddress: PublicKey
  ): Promise<AccountWithAddress<CheckpointClaimRecord>> => {
    const claimRecordAddress = getPayoutClaimRecordAddress(crunchAddress, cruncherAddress);
    return {
      address: claimRecordAddress,
      account: await program.account.checkpointClaimRecord.fetch(claimRecordAddress),
    };
  };

  const getCruncherIndexInCrunch = (crunch: CrunchAccount, cruncherAddress: PublicKey): number => {
    let cruncher_index = crunch.crunchers.findIndex(
      (cruncher) => cruncher.toBase58() === cruncherAddress.toBase58()
    );

    return cruncher_index;
  };

  return {
    getCheckpointsForCrunch,
    getCoordinatorAddress,
    getCoordinatorConfigAddress,
    getCrunchAddress,
    getCrunch,
    getCoordinatorConfig,
    getCruncherAddress,
    getCruncher,
    getModelAddress,
    getModel,
    getCrunchModelsAddress,
    getCrunchModels,
    getPayoutCheckpointAddress,
    getCurrentPayoutCheckpoint,
    getPayoutClaimRecordForCruncher,
    getCruncherIndexInCrunch,
  };
};
