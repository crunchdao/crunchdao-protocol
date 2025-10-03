import { PublicKey } from "@solana/web3.js";
import { Coordinator } from "@crunchdao/programs";
import { IdlAccounts } from "@coral-xyz/anchor";
import { DesiredState } from "./services/crunch";

export type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];
export type CrunchAccount = IdlAccounts<Coordinator>["crunch"];
export type CruncherAccount = IdlAccounts<Coordinator>["cruncher"];
export type ModelAccount = IdlAccounts<Coordinator>["model"];
export type CrunchModelsAccount = IdlAccounts<Coordinator>["crunchModels"];
export type Checkpoint = IdlAccounts<Coordinator>["checkpoint"];
export type CheckpointClaimRecord = IdlAccounts<Coordinator>["checkpointClaimRecord"];

export type AccountWithAddress<T> = {
  address: PublicKey;
  account: T;
};

export type CruncherModelWithDesiredState = ModelAccount & {
  desiredState: DesiredState;
};

export type Prize = {
  prizeId: string;
  timestamp: number;
  model: string;
  prize: number;
};
