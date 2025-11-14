import { Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";

import { Staking } from "@crunchdao/programs";
import { deserializeStakeAccountPositions, PositionsData } from "./utils/position";
import { STAKING_POSITIONS_SEED } from "./services/staking";

export class StakingStatistics {
  private stakingProgram: Program<Staking>;

  constructor(stakingProgram: Program<Staking>) {
    this.stakingProgram = stakingProgram;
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
      } catch (error) {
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
}
