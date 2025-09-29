  //contains all accounts/pdas for the crunch program
  import { Program, IdlAccounts, Address } from "@coral-xyz/anchor";

  import { Commitment, PublicKey } from "@solana/web3.js";
  import { isAccountDoesNotExistError } from "../utils/utils";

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
  import { RateLimiter, RateLimiterConfig, createThrottledFunction } from "../utils/rate-limiter";
  import { getRateLimiterConfig } from "../config/rate-limiter-config";

  export type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];
  export type CrunchAccount = IdlAccounts<Coordinator>["crunch"];
  export type CruncherAccount = IdlAccounts<Coordinator>["cruncher"];
  export type ModelAccount = IdlAccounts<Coordinator>["model"];
  export type CrunchModelsAccount = IdlAccounts<Coordinator>["crunchModels"];
  export type Checkpoint = IdlAccounts<Coordinator>["checkpoint"];
  export type CheckpointClaimRecord = IdlAccounts<Coordinator>["checkpointClaimRecord"];

  type CrunchAccountServiceContext = {
    program: Program<Coordinator>;
    rateLimiterConfig?: RateLimiterConfig;
  };

  export type CrunchAccountService = {
    getCoordinatorConfigAddress: () => PublicKey;
    getCoordinatorConfig: () => Promise<CoordinatorConfig>;
    getCrunchAddress: (name: string) => PublicKey;
    getCrunch: (crunchAddress: PublicKey, commitment?: Commitment) => Promise<CrunchAccount>;
    getCruncherAddress: (wallet: PublicKey) => PublicKey;
    getCoordinatorAddress: (wallet: PublicKey) => PublicKey;
    getCruncher: (
      wallet: PublicKey,
      commitment?: Commitment
    ) => Promise<AccountWithAddress<CruncherAccount>>;
    getModelAddress: (cruncher: PublicKey, modelId: string) => PublicKey;
    getModelByAddress: (
      modelAddress: Address,
      commitment?: Commitment
    ) => Promise<ModelAccount | null>;
    getModel: (
      cruncher: PublicKey,
      modelId: string,
      commitment?: Commitment
    ) => Promise<AccountWithAddress<ModelAccount>>;
    getCrunchModelsAddress: (crunch: PublicKey) => PublicKey;
    getCrunchModels: (
      crunch: PublicKey,
      commitment?: Commitment
    ) => Promise<AccountWithAddress<CrunchModelsAccount>>;
    getCheckpointAddress: (crunchAddress: PublicKey, checkpointIndex: number) => PublicKey;
    getCheckpointsForCrunch: (crunchAddress: PublicKey) => Promise<AccountWithAddress<Checkpoint>[]>;
    getCheckpoint: (checkpointAddress: PublicKey, commitment?: Commitment) => Promise<Checkpoint>;
    getCurrentCheckpoint: (
      crunchAddress: PublicKey,
      commitment?: Commitment
    ) => Promise<AccountWithAddress<Checkpoint>>;
    getPayoutClaimRecordForCruncher: (
      crunchAddress: PublicKey,
      cruncherAddress: PublicKey,
      commitment?: Commitment
    ) => Promise<AccountWithAddress<CheckpointClaimRecord>>;
    getCruncherIndexInCrunch: (crunch: CrunchAccount, cruncherAddress: PublicKey) => number;
  };

  export const CrunchAccountServiceWithContext = function (
    context: CrunchAccountServiceContext
  ): CrunchAccountService {
    const program = context.program;
    
    // Initialize rate limiter with provided config or config from environment/defaults
    const rateLimiterConfig = context.rateLimiterConfig || getRateLimiterConfig();
    const rateLimiter = new RateLimiter(rateLimiterConfig);
    
    // Create throttled versions of program account fetch methods
    const throttledCrunchFetch = createThrottledFunction(
      (address: PublicKey, commitment?: Commitment) => program.account.crunch.fetch(address, commitment),
      rateLimiter
    );
    
    const throttledCoordinatorConfigFetch = createThrottledFunction(
      (address: PublicKey) => program.account.coordinatorConfig.fetch(address),
      rateLimiter
    );
    
    const throttledCruncherFetch = createThrottledFunction(
      (address: PublicKey, commitment?: Commitment) => program.account.cruncher.fetch(address, commitment),
      rateLimiter
    );
    
    const throttledModelFetchNullable = createThrottledFunction(
      (address: Address, commitment?: Commitment) => program.account.model.fetchNullable(address, commitment),
      rateLimiter
    );
    
    const throttledCrunchModelsFetch = createThrottledFunction(
      (address: PublicKey, commitment?: Commitment) => program.account.crunchModels.fetch(address, commitment),
      rateLimiter
    );
    
    const throttledCheckpointFetch = createThrottledFunction(
      (address: PublicKey, commitment?: Commitment) => program.account.checkpoint.fetch(address, commitment),
      rateLimiter
    );
    
    const throttledCheckpointClaimRecordFetch = createThrottledFunction(
      (address: PublicKey, commitment?: Commitment) => program.account.checkpointClaimRecord.fetch(address, commitment),
      rateLimiter
    );
    
    const throttledCheckpointAll = createThrottledFunction(
      (filters: any[]) => program.account.checkpoint.all(filters),
      rateLimiter
    );

    const getCrunchAddress = (name: string): PublicKey => {
      return PublicKey.findProgramAddressSync(
        [Buffer.from(SEED_CRUNCH), Buffer.from(name)],
        program.programId
      )[0];
    };

    const getCoordinatorAddress = (wallet: PublicKey): PublicKey => {
      return PublicKey.findProgramAddressSync(
        [Buffer.from(SEED_COORDINATOR), wallet.toBuffer()],
        program.programId
      )[0];
    };

    async function getCrunch(
      crunchAddress: PublicKey,
      commitment?: Commitment
    ): Promise<CrunchAccount> {
      return await throttledCrunchFetch(crunchAddress, commitment);
    }

    const getCoordinatorConfigAddress = (): PublicKey => {
      return PublicKey.findProgramAddressSync([Buffer.from(SEED_CONFIG)], program.programId)[0];
    };

    const getCoordinatorConfig = async (): Promise<CoordinatorConfig> => {
      const address = getCoordinatorConfigAddress();
      return await throttledCoordinatorConfigFetch(address);
    };

    const getCruncherAddress = (wallet: PublicKey): PublicKey => {
      const [cruncherAddress] = PublicKey.findProgramAddressSync(
        [Buffer.from(SEED_CRUNCHER), wallet.toBuffer()],
        program.programId
      );
      return cruncherAddress;
    };

    const getCruncher = async (
      wallet: PublicKey,
      commitment?: Commitment
    ): Promise<AccountWithAddress<CruncherAccount>> => {
      const cruncherAddress = getCruncherAddress(wallet);

      return {
        address: cruncherAddress,
        account: await throttledCruncherFetch(cruncherAddress, commitment),
      };
    };

    const getModelAddress = (cruncher: PublicKey, modelId: string): PublicKey => {
      return PublicKey.findProgramAddressSync(
        [Buffer.from(SEED_MODEL), cruncher.toBuffer(), Buffer.from(modelId)],
        program.programId
      )[0];
    };

    const getModelByAddress = async (
      modelAddress: Address,
      commitment?: Commitment
    ): Promise<ModelAccount | null> => {
      return await throttledModelFetchNullable(modelAddress, commitment);
    };

    const getModel = async (
      cruncher: PublicKey,
      modelId: string,
      commitment?: Commitment
    ): Promise<AccountWithAddress<ModelAccount>> => {
      const modelAddress = getModelAddress(cruncher, modelId);
      return {
        address: modelAddress,
        account: await getModelByAddress(modelAddress, commitment),
      };
    };

    const getCrunchModelsAddress = (crunch: PublicKey): PublicKey => {
      return PublicKey.findProgramAddressSync(
        [Buffer.from(SEED_CRUNCH_MODELS), crunch.toBuffer()],
        program.programId
      )[0];
    };

    const getCrunchModels = async (
      crunch: PublicKey,
      commitment?: Commitment
    ): Promise<AccountWithAddress<CrunchModelsAccount>> => {
      const crunchModelsAddress = getCrunchModelsAddress(crunch);
      return {
        address: crunchModelsAddress,
        account: await throttledCrunchModelsFetch(crunchModelsAddress, commitment),
      };
    };

    const getCheckpointAddress = (crunchAddress: PublicKey, checkpointIndex: number): PublicKey => {
      const checkpointIndexBytes = Buffer.alloc(2);
      checkpointIndexBytes.writeUInt16LE(checkpointIndex, 0);

      return PublicKey.findProgramAddressSync(
        [Buffer.from(SEED_PAYOUT_CHECKPOINT), crunchAddress.toBuffer(), checkpointIndexBytes],
        program.programId
      )[0];
    };

    const getCheckpoint = async (
      checkpointAddress: PublicKey,
      commitment?: Commitment
    ): Promise<Checkpoint> => {
      return await throttledCheckpointFetch(checkpointAddress, commitment);
    };

    const getCurrentCheckpoint = async (
      crunchAddress: PublicKey,
      commitment?: Commitment
    ): Promise<AccountWithAddress<Checkpoint | null>> => {
      const crunch = await getCrunch(crunchAddress, commitment);
      log.debug("getting current payout checkpoint by index", crunch.lastCheckpointIndex);
      log.debug("crunch in service", crunchAddress.toBase58(), crunch);

      const checkpointAddress = getCheckpointAddress(crunchAddress, crunch.lastCheckpointIndex);
      try {
        return {
          address: checkpointAddress,
          account: await throttledCheckpointFetch(checkpointAddress, commitment),
        };
      } catch (e) {
        log.debug("Checkpoint account does not exist (expected for crunches with no checkpoints)", e);
        //assume the checkpoint does not exist
        if (isAccountDoesNotExistError(e)) {
          return null;
        }
        throw e;
      }
    };

    const getCheckpointsForCrunch = async (
      crunchAddress: PublicKey
    ): Promise<AccountWithAddress<Checkpoint>[]> => {
      const checkpoints = await throttledCheckpointAll([
        {
          memcmp: {
            offset: 8 + 1, // Offset for the `crunch` field in the Checkpoint data, is 8 bytes for the discriminator and 1 byte for the status
            bytes: bs58.encode(Buffer.from(crunchAddress.toBuffer())), // crunch: crunchAddress
          },
        },
      ]);
      return checkpoints
        .map((checkpoint) => ({
          address: checkpoint.publicKey,
          account: checkpoint.account,
        }))
        .sort((a, b) => a.account.index - b.account.index);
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
      cruncherAddress: PublicKey,
      commitment?: Commitment
    ): Promise<AccountWithAddress<CheckpointClaimRecord>> => {
      const claimRecordAddress = getPayoutClaimRecordAddress(crunchAddress, cruncherAddress);
      return {
        address: claimRecordAddress,
        account: await throttledCheckpointClaimRecordFetch(claimRecordAddress, commitment),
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
      getModelByAddress,
      getModel,
      getCrunchModelsAddress,
      getCrunchModels,
      getCheckpointAddress,
      getCurrentCheckpoint,
      getCheckpoint,
      getPayoutClaimRecordForCruncher,
      getCruncherIndexInCrunch,
    };
  };
