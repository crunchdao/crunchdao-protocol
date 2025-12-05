import { Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";

import { Staking, CoordinatorPool } from "@crunchdao/programs";
import { deserializeStakeAccountPositions, PositionsData } from "./utils/position";
import { STAKING_POSITIONS_SEED } from "./services/staking";
import { getStakingAccountAddress } from "./pdas";
import { CoordinatorPoolDataProxy } from "./services/coordinator-pool/coordinator-pool-proxy";

// FRAC_64_MULTIPLIER from the Rust program
const FRAC_64_MULTIPLIER = 1_000_000_000n;

export type CruncherRewards = {
  address: string;
  selfRewards: bigint;
  delegateRewards: bigint;
  totalRewards: bigint;
};

export class StakingStatistics {
  private stakingProgram: Program<Staking>;
  private coordinatorPoolProgram: Program<CoordinatorPool>;

  constructor(stakingProgram: Program<Staking>, coordinatorPoolProgram: Program<CoordinatorPool>) {
    this.stakingProgram = stakingProgram;
    this.coordinatorPoolProgram = coordinatorPoolProgram;
  }

  public async getTopStakersForCoordinator(
    coordinatorAddress: PublicKey,
    limit: number = 5
  ): Promise<{ address: string; amount: bigint }[]> {
    // Fetch all staking accounts
    const stakeAccounts = await this.stakingProgram.account.stakingAccount.all();
    // Derive position data addresses for each user
    const positionDataAddresses = await Promise.all(
      stakeAccounts.map((account) =>
        PublicKey.createWithSeed(
          account.account.userKey,
          STAKING_POSITIONS_SEED,
          this.stakingProgram.programId
        )
      )
    );

    // Fetch all position data accounts in a single batch call
    const positionAccountInfos =
      await this.stakingProgram.provider.connection.getMultipleAccountsInfo(positionDataAddresses);

    // Map to track total staked amount per user for this coordinator
    const stakerAmounts = new Map<string, bigint>();

    // Process each position data account
    for (let i = 0; i < positionAccountInfos.length; i++) {
      const accountInfo = positionAccountInfos[i];
      if (!accountInfo) {
        continue; // Account doesn't exist yet
      }

      try {
        const positionsAccount = deserializeStakeAccountPositions(
          positionDataAddresses[i],
          accountInfo.data,
          this.stakingProgram.idl
        );

        const positionsData = PositionsData.fromPositionsAccount(positionsAccount);
        const coordinatorPositions = positionsData.getCoordinatorPositions(coordinatorAddress);

        // Sum up all positions for this coordinator
        const totalForCoordinator = coordinatorPositions.reduce(
          (sum, position) => sum + position.amount,
          0n
        );

        if (totalForCoordinator > 0n) {
          const userAddress = positionsAccount.data.owner.toBase58();
          stakerAmounts.set(userAddress, totalForCoordinator);
        }
      } catch {
        // Skip accounts that fail to deserialize
        continue;
      }
    }

    // Sort by amount descending and return top N
    const sortedStakers = Array.from(stakerAmounts.entries())
      .map(([address, amount]) => ({ address, amount }))
      .sort((a, b) => {
        if (b.amount > a.amount) return 1;
        if (b.amount < a.amount) return -1;
        return 0;
      })
      .slice(0, limit);

    return sortedStakers;
  }

  /**
   * Get rewards per cruncher for a specific epoch, divided into self and delegate rewards.
   *
   * @param epoch - The epoch to calculate rewards for
   * @returns Array of cruncher rewards with self and delegate breakdown
   */
  public async getRewardsPerCruncherForEpoch(epoch: bigint): Promise<CruncherRewards[]> {
    // Get coordinator pool data with events
    const poolDataProxy = await CoordinatorPoolDataProxy.createCoordinatorPoolDataProxy(
      this.coordinatorPoolProgram
    );
    const events = poolDataProxy.getEvents();
    const coordinators = poolDataProxy.getCoordinators();

    // Find the event for the requested epoch
    const epochEvent = events.find((event) => event.epoch === epoch);
    if (!epochEvent) {
      throw new Error(`No event found for epoch ${epoch}`);
    }

    // Build a map of coordinator public key to index
    const coordinatorIndexMap = new Map<string, number>();
    coordinators.forEach((coordinator, index) => {
      coordinatorIndexMap.set(coordinator.toBase58(), index);
    });

    // Build a set of coordinator staking account addresses for quick lookup
    const coordinatorStakingAccounts = new Set<string>();
    coordinators.forEach((coordinator) => {
      const stakingAccountAddress = getStakingAccountAddress(coordinator);
      coordinatorStakingAccounts.add(stakingAccountAddress.toBase58());
    });

    // Fetch all staking accounts
    const stakeAccounts = await this.stakingProgram.account.stakingAccount.all();

    // Derive position data addresses for each user
    const positionDataAddresses = await Promise.all(
      stakeAccounts.map((account) =>
        PublicKey.createWithSeed(
          account.account.userKey,
          STAKING_POSITIONS_SEED,
          this.stakingProgram.programId
        )
      )
    );

    // Fetch all position data accounts in a single batch call
    const positionAccountInfos =
      await this.stakingProgram.provider.connection.getMultipleAccountsInfo(positionDataAddresses);

    // Map to track rewards per cruncher
    const cruncherRewardsMap = new Map<string, { selfRewards: bigint; delegateRewards: bigint }>();

    // Process each position data account
    for (let i = 0; i < positionAccountInfos.length; i++) {
      const accountInfo = positionAccountInfos[i];
      if (!accountInfo) {
        continue; // Account doesn't exist yet
      }

      try {
        const positionsAccount = deserializeStakeAccountPositions(
          positionDataAddresses[i],
          accountInfo.data,
          this.stakingProgram.idl
        );

        const positionsData = PositionsData.fromPositionsAccount(positionsAccount);
        const ownerAddress = positionsData.getOwner().toBase58();
        const ownerStakingAccount = getStakingAccountAddress(positionsData.getOwner());

        // Get all coordinator positions
        const coordinatorPositions = positionsData.getCoordinatorPositions();

        for (const position of coordinatorPositions) {
          const coordinatorPool = position.targetWithParameters.coordinatorPool;
          if (!coordinatorPool) {
            continue;
          }

          const coordinatorKey = coordinatorPool.coordinator.toBase58();
          const coordinatorIndex = coordinatorIndexMap.get(coordinatorKey);

          if (coordinatorIndex === undefined) {
            continue; // Coordinator not in pool
          }

          // Determine if this is self-delegation
          // Self-delegation is when the owner's staking account matches the coordinator's staking account
          const coordinatorStakingAccount = getStakingAccountAddress(coordinatorPool.coordinator);
          const isSelfDelegation = ownerStakingAccount.equals(coordinatorStakingAccount);

          // Get the appropriate reward ratio from the event
          const eventData = epochEvent.eventData[coordinatorIndex];
          if (!eventData) {
            continue;
          }

          const rewardRatio = isSelfDelegation
            ? eventData.selfRewardRatio
            : eventData.otherRewardRatio;

          // Calculate reward using the formula from the Rust program:
          // reward_rate_per_token = (y * reward_ratio) / FRAC_64_MULTIPLIER
          // total_reward = (amount * reward_rate_per_token) / FRAC_64_MULTIPLIER
          const emission = epochEvent.emission; // Using baseEmission as 'y'
          const amount = position.amount;

          const rewardRatePerToken = (emission * rewardRatio) / FRAC_64_MULTIPLIER;
          const totalReward = (amount * rewardRatePerToken) / FRAC_64_MULTIPLIER;

          // Initialize if not exists
          if (!cruncherRewardsMap.has(ownerAddress)) {
            cruncherRewardsMap.set(ownerAddress, { selfRewards: 0n, delegateRewards: 0n });
          }

          const currentRewards = cruncherRewardsMap.get(ownerAddress)!;
          if (isSelfDelegation) {
            currentRewards.selfRewards += totalReward;
          } else {
            currentRewards.delegateRewards += totalReward;
          }
        }
      } catch {
        // Skip accounts that fail to deserialize
        continue;
      }
    }

    // Convert map to array and sort by total rewards descending
    const results: CruncherRewards[] = Array.from(cruncherRewardsMap.entries())
      .map(([address, rewards]) => ({
        address,
        selfRewards: rewards.selfRewards,
        delegateRewards: rewards.delegateRewards,
        totalRewards: rewards.selfRewards + rewards.delegateRewards,
      }))
      .sort((a, b) => {
        if (b.totalRewards > a.totalRewards) return 1;
        if (b.totalRewards < a.totalRewards) return -1;
        return 0;
      });

    return results;
  }
}
