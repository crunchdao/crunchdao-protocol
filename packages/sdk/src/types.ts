import type { BN, IdlTypes } from "@coral-xyz/anchor";

import { PublicKey } from "@solana/web3.js";
import { IdlAccounts } from "@coral-xyz/anchor";
import { DesiredState } from "./services/crunch";
import type { Staking, CoordinatorPool, Coordinator } from "@crunchdao/programs";

export type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];
export type CrunchAccount = IdlAccounts<Coordinator>["crunch"];
export type CruncherAccount = IdlAccounts<Coordinator>["cruncher"];
export type ModelAccount = IdlAccounts<Coordinator>["model"];
export type CrunchModelsAccount = IdlAccounts<Coordinator>["crunchModels"];
export type CrunchModelsZeroCopy = IdlAccounts<Coordinator>["crunchModelsZeroCopy"];
export type Checkpoint = IdlAccounts<Coordinator>["checkpoint"];
export type CheckpointClaimRecord = IdlAccounts<Coordinator>["checkpointClaimRecord"];
export type CrunchModelsConfig = IdlAccounts<Coordinator>["crunchModelsConfig"];

// This type converts all From types to To types in a given object.
export type Convert<T, From, To> = T extends From
  ? To
  : T extends (infer U)[]
  ? Convert<U, From, To>[]
  : T extends Record<string, unknown>
  ? {
      [K in keyof T]: Convert<T[K], From, To>;
    }
  : T;

export type ConvertBNToBigInt<T> = Convert<T, BN, bigint>;
export type ConvertBigIntToBN<T> = Convert<T, bigint, BN>;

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

export type TargetWithParameters = IdlTypes<Staking>["targetWithParameters"];

export type PositionAnchor = IdlTypes<Staking>["position"];
export type Position = ConvertBNToBigInt<PositionAnchor>;

export enum PositionState {
  LOCKING,
  LOCKED,
  PREUNLOCKING, // Waiting for the cooldown period to begin after undelegation.
  UNLOCKING, // Currently in the cooldown period before stake can be withdrawn.
  UNLOCKED,
}

export type PoolConfigAnchor = IdlAccounts<CoordinatorPool>["coordinatorPoolConfig"];
export type PoolConfig = ConvertBNToBigInt<PoolConfigAnchor>;

export type CoordinatorPoolDataAnchor = IdlAccounts<CoordinatorPool>["coordinatorPoolData"];
export type CoordinatorPoolData = ConvertBNToBigInt<CoordinatorPoolDataAnchor>;

export type SeasonsAnchor = IdlAccounts<CoordinatorPool>["seasons"];
export type Seasons = ConvertBNToBigInt<SeasonsAnchor>;

export type Season = {
  startEpoch: bigint;
  endEpoch: bigint;
  epochEmission: bigint;
  coordinators: bigint[];
};
