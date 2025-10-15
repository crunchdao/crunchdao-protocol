
import { IdlAccounts } from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { CoordinatorPool } from "@crunchdao/programs";
import { PublicKey } from "@solana/web3.js";
import {COORDINATOR_POOL_CONFIG } from "./constants";
import { amount } from "@metaplex-foundation/js";

type CoordinatorPoolConfig = IdlAccounts<CoordinatorPool>["coordinatorPoolConfig"];
export type CoordinatorPoolData = IdlAccounts<CoordinatorPool>["coordinatorPoolData"];

export async function getCoordinatorPoolConfigPDA(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<PublicKey> {
  const [coordinatorPoolDataPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from(COORDINATOR_POOL_CONFIG)],
    coordinatorPoolProgram.programId
  );
  return coordinatorPoolDataPDA;
}

export async function getCoordinatorPoolConfig(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<CoordinatorPoolConfig> {
  return await coordinatorPoolProgram.account.coordinatorPoolConfig.fetch(
    await getCoordinatorPoolConfigPDA(coordinatorPoolProgram)
  );
}

type StakedAmount = {
  self: number,
  delegated: number
}


/* 
    Proxy class to interact with CoordinatorPoolData account 
    For now just load the complete account once and provide getters
    In future we can add methods to slice specific fields from the account
*/
export class CoordinatorPoolDataProxy  {
  coordinatorPoolProgram: Program<CoordinatorPool>;
  coordinatorPoolData: CoordinatorPoolData | null = null;

  constructor(coordinatorPoolProgram: Program<CoordinatorPool>) {
    this.coordinatorPoolProgram = coordinatorPoolProgram;
  }

  private loadCoordinatorPoolData = async () => {
    if (!this.coordinatorPoolData) {
      const config = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);
      this.coordinatorPoolData = await this.coordinatorPoolProgram.account.coordinatorPoolData.fetch(
        config.coordinatorPoolData
      );
    }
  }

  private filterNonDefaultPublicKeys = (keys: PublicKey[]) => {
    return keys.filter(key => !key.equals(PublicKey.default));
  }

  private findCoordinatorIndex = async (coordinator: PublicKey) => {
    await this.loadCoordinatorPoolData();
    const index = this.coordinatorPoolData!.coordinators.findIndex(c => c.equals(coordinator));
    if (index === -1) {
      throw new Error(`Coordinator ${coordinator.toBase58()} not found in pool`);
    }
    return index;
  }

  getCoordinators = async () => {
    await this.loadCoordinatorPoolData();
    return this.filterNonDefaultPublicKeys(this.coordinatorPoolData!.coordinators);
  }

  getLastUpdatedEpoch = async () => {
    await this.loadCoordinatorPoolData();
    return this.coordinatorPoolData!.lastUpdatedEpoch;
  }

  /*
   * Return the total staked amounts for a given coordinator, this is the amount at start of epoch + delta
   * self - amount staked by the coordinator itself
   * delegated - amount staked by delegators to this coordinator
   */
  getStakedAmountsForCoordinator = async (coordinator: PublicKey) => {
    await this.loadCoordinatorPoolData();
    const coordinatorIndex = await this.findCoordinatorIndex(coordinator);
    const delState = this.coordinatorPoolData!.delState[coordinatorIndex]!;
    const selfDelState = this.coordinatorPoolData!.selfDelState[coordinatorIndex]!;
    return {
      self: Number(selfDelState.totalDelegation.add(selfDelState.deltaDelegation)),
      delegated: Number(delState.totalDelegation.add(delState.deltaDelegation))
    } as StakedAmount;
  }
     
  getData = async () => {
    await this.loadCoordinatorPoolData();
    return this.coordinatorPoolData!;
  }
} 