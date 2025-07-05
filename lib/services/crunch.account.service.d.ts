import { Program, IdlAccounts, Address } from "@coral-xyz/anchor";
import { Commitment, PublicKey } from "@solana/web3.js";
import { Coordinator } from "../../target/types/coordinator";
import { AccountWithAddress } from "./types";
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
    getCrunchAddress: (name: string) => PublicKey;
    getCrunch: (crunchAddress: PublicKey, commitment?: Commitment) => Promise<CrunchAccount>;
    getCruncherAddress: (wallet: PublicKey) => PublicKey;
    getCoordinatorAddress: (wallet: PublicKey) => PublicKey;
    getCruncher: (wallet: PublicKey, commitment?: Commitment) => Promise<AccountWithAddress<CruncherAccount>>;
    getModelAddress: (cruncher: PublicKey, modelId: string) => PublicKey;
    getModelByAddress: (modelAddress: Address, commitment?: Commitment) => Promise<ModelAccount | null>;
    getModel: (cruncher: PublicKey, modelId: string, commitment?: Commitment) => Promise<AccountWithAddress<ModelAccount>>;
    getCrunchModelsAddress: (crunch: PublicKey) => PublicKey;
    getCrunchModels: (crunch: PublicKey, commitment?: Commitment) => Promise<AccountWithAddress<CrunchModelsAccount>>;
    getCheckpointAddress: (crunchAddress: PublicKey, checkpointIndex: number) => PublicKey;
    getCheckpointsForCrunch: (crunchAddress: PublicKey) => Promise<AccountWithAddress<Checkpoint>[]>;
    getCheckpoint: (checkpointAddress: PublicKey, commitment?: Commitment) => Promise<Checkpoint>;
    getCurrentCheckpoint: (crunchAddress: PublicKey, commitment?: Commitment) => Promise<AccountWithAddress<Checkpoint>>;
    getPayoutClaimRecordForCruncher: (crunchAddress: PublicKey, cruncherAddress: PublicKey, commitment?: Commitment) => Promise<AccountWithAddress<CheckpointClaimRecord>>;
    getCruncherIndexInCrunch: (crunch: CrunchAccount, cruncherAddress: PublicKey) => number;
};
export declare const CrunchAccountServiceWithContext: (context: CrunchAccountServiceContext) => CrunchAccountService;
export {};
//# sourceMappingURL=crunch.account.service.d.ts.map