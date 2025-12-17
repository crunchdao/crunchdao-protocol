import { IdlAccounts } from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { CoordinatorPool } from "@crunchdao/programs";
import { PublicKey } from "@solana/web3.js";
import { COORDINATOR_POOL_CONFIG } from "./constants";
import { CoordinatorPoolData } from "../../types";
import { convertBNToBigInt } from "../../utils/bn";
import { assert } from "../../utils";
import { getStakingAccountAddress } from "../../pdas";

type CoordinatorPoolConfig = IdlAccounts<CoordinatorPool>["coordinatorPoolConfig"];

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
  self: bigint;
  delegated: bigint;
};

export type CoordinatorData = {
  pubkey: PublicKey;
  stakeAccount: PublicKey | null;
  totalDelegation: bigint;
  totalDelegationDelta: bigint;
  selfDelegation: bigint;
  selfDelegationDelta: bigint;
}[];

/* 
    Proxy class to interact with CoordinatorPoolData account 
    For now just load the complete account once and provide getters
    In future we can add methods to slice specific fields from the account
*/
export class CoordinatorPoolDataProxy {
  coordinatorPoolProgram: Program<CoordinatorPool>;
  coordinatorPoolData: CoordinatorPoolData | null = null;

  public static createCoordinatorPoolDataProxy = async (
    coordinatorPoolProgram: Program<CoordinatorPool>
  ): Promise<CoordinatorPoolDataProxy> => {
    const proxy = new CoordinatorPoolDataProxy(coordinatorPoolProgram);
    await proxy.loadCoordinatorPoolData();
    return proxy;
  };

  /**
   * Private constructor to enforce use of the static factory method.
   * Direct instantiation is disallowed to ensure the instance is properly initialized
   * with loaded CoordinatorPoolData. Please use {@link createCoordinatorPoolDataProxy}
   * to create and initialize instances of this class.
   */
  private constructor(coordinatorPoolProgram: Program<CoordinatorPool>) {
    this.coordinatorPoolProgram = coordinatorPoolProgram;
  }

  public loadCoordinatorPoolData = async () => {
    if (!this.coordinatorPoolData) {
      const config = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);
      this.coordinatorPoolData = convertBNToBigInt(
        await this.coordinatorPoolProgram.account.coordinatorPoolData.fetch(
          config.coordinatorPoolData
        )
      );
    }
  };

  reload = async () => {
    this.coordinatorPoolData = null;
    await this.loadCoordinatorPoolData();
  };

  private filterNonDefaultPublicKeys = (keys: PublicKey[]) => {
    return keys.filter((key) => !key.equals(PublicKey.default));
  };

  private findCoordinatorIndex = (coordinator: PublicKey) => {
    const index = this.coordinatorPoolData!.coordinators.findIndex((c) => c.equals(coordinator));
    if (index === -1) {
      throw new Error(`Coordinator ${coordinator.toBase58()} not found in pool`);
    }
    return index;
  };

  getCoordinators = () => {
    assert(this.coordinatorPoolData !== null);
    return this.filterNonDefaultPublicKeys(this.coordinatorPoolData.coordinators);
  };

  getDelegations = () => {
    assert(this.coordinatorPoolData !== null);
    return this.coordinatorPoolData?.delState.filter(
      (_, index) => !this.coordinatorPoolData!.coordinators[index]!.equals(PublicKey.default)
    );
  };

  getSelfDelegations = () => {
    assert(this.coordinatorPoolData);
    return this.coordinatorPoolData?.selfDelState.filter(
      (_, index) => !this.coordinatorPoolData!.coordinators[index]!.equals(PublicKey.default)
    );
  };

  getTotalStaked = () => {
    assert(this.coordinatorPoolData);
    let totalStaked = 0n;
    for (let i = 0; i < this.getCoordinators().length; i++) {
      const delState = this.coordinatorPoolData!.delState[i]!;
      const selfDelState = this.coordinatorPoolData!.selfDelState[i]!;
      totalStaked += delState.totalDelegation + delState.deltaDelegation;
      totalStaked += selfDelState.totalDelegation + selfDelState.deltaDelegation;
    }
    return totalStaked;
  };

  getClaimableRewards = () => {
    assert(this.coordinatorPoolData);
    return this.coordinatorPoolData!.claimableRewards;
  };

  getLastUpdatedEpoch = () => {
    assert(this.coordinatorPoolData);
    return this.coordinatorPoolData!.lastUpdatedEpoch;
  };

  getEvents = () => {
    assert(this.coordinatorPoolData);
    return this.coordinatorPoolData!.events;
  };

  getNumEvents = () => {
    assert(this.coordinatorPoolData);
    return this.coordinatorPoolData!.numEvents;
  };

  getCoordinatorEmissionsConfig = () => {
    assert(this.coordinatorPoolData);
    return this.coordinatorPoolData!.coordinatorEmissionsConfig;
  };

  getCoordinatorCrunchFundConfig = () => {
    assert(this.coordinatorPoolData);
    return this.coordinatorPoolData!.coordinatorCrunchFundConfig;
  };

  getFundBudgets = () => {
    assert(this.coordinatorPoolData);
    return this.coordinatorPoolData!.fundBudget;
  };

  getNumSlashEventsArray = () => {
    assert(this.coordinatorPoolData);
    return this.coordinatorPoolData!.numSlashEvents;
  };

  getSnapshot = () => {
    assert(this.coordinatorPoolData);
    return this.coordinatorPoolData!;
  };

  /*
   * Return the total staked amounts for a given coordinator, this is the amount at start of epoch + delta
   * self - amount staked by the coordinator itself
   * delegated - amount staked by delegators to this coordinator
   */
  getStakedAmountsForCoordinator = (coordinator: PublicKey) => {
    const coordinatorIndex = this.findCoordinatorIndex(coordinator);
    const delState = this.coordinatorPoolData!.delState[coordinatorIndex]!;
    const selfDelState = this.coordinatorPoolData!.selfDelState[coordinatorIndex]!;
    return {
      self: selfDelState.totalDelegation + selfDelState.deltaDelegation,
      delegated: delState.totalDelegation + delState.deltaDelegation,
    } as StakedAmount;
  };

  getData = async () => {
    await this.loadCoordinatorPoolData();
    return this.coordinatorPoolData!;
  };

  extractCoordinatorData = async () => {
    await this.loadCoordinatorPoolData();
    const coordinatorPoolData = this.coordinatorPoolData!;
    return (await this.getCoordinators()).map((coordinator, index) => ({
      pubkey: coordinator,
      stakeAccount: getStakingAccountAddress(coordinator),
      totalDelegation:
        (coordinatorPoolData.delState[index]?.totalDelegation ?? 0n) +
        (coordinatorPoolData.selfDelState[index]?.totalDelegation ?? 0n),
      totalDelegationDelta:
        (coordinatorPoolData.delState[index]?.deltaDelegation ?? 0n) +
        (coordinatorPoolData.selfDelState[index]?.deltaDelegation ?? 0n),
      selfDelegation: coordinatorPoolData.selfDelState[index]?.totalDelegation ?? 0n,
      selfDelegationDelta: coordinatorPoolData.selfDelState[index]?.deltaDelegation ?? 0n,
    }));
  };
}
