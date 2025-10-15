import { IdlAccounts } from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { CoordinatorPool } from "@crunchdao/programs";
import { PublicKey } from "@solana/web3.js";
import { COORDINATOR_POOL_CONFIG } from "./constants";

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

/* 
    Proxy class to interact with CoordinatorPoolData account 
    For now just load the complete account once and provide getters
    In future we can add methods to slice specific fields from the account
*/
export class CoordinatorPoolDataProxy {
  coordinatorPoolProgram: Program<CoordinatorPool>;
  coordinatorPoolData: CoordinatorPoolData | null = null;

  constructor(coordinatorPoolProgram: Program<CoordinatorPool>) {
    this.coordinatorPoolProgram = coordinatorPoolProgram;
  }

  private loadCoordinatorPoolData = async () => {
    if (!this.coordinatorPoolData) {
      const config = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);
      this.coordinatorPoolData =
        await this.coordinatorPoolProgram.account.coordinatorPoolData.fetch(
          config.coordinatorPoolData
        );
    }
  };

  private filterNonDefaultPublicKeys = (keys: PublicKey[]) => {
    return keys.filter((key) => !key.equals(PublicKey.default));
  };

  getCoordinators = async () => {
    await this.loadCoordinatorPoolData();
    return this.filterNonDefaultPublicKeys(this.coordinatorPoolData!.coordinators);
  };

  getLastUpdatedEpoch = async () => {
    await this.loadCoordinatorPoolData();
    return this.coordinatorPoolData!.lastUpdatedEpoch;
  };

  getData = async () => {
    await this.loadCoordinatorPoolData();
    return this.coordinatorPoolData!;
  };
}
