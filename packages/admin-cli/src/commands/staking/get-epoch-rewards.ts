import { BaseCommand, createTable } from "@crunchdao/shared-cli";
import {
  StakingStatistics,
  formatCrunch,
  getCoordinatorPoolDataProxy,
  CruncherRewards,
} from "@crunchdao/sdk";
import chalk from "chalk";

export class GetEpochRewardsCommand extends BaseCommand {
  async execute(epoch?: string): Promise<void> {
    try {
      this.displayAction("Fetching Epoch Rewards");

      // Get the epoch to query
      let targetEpoch: bigint;

      if (epoch) {
        targetEpoch = BigInt(epoch);
      } else {
        // Default to the last completed epoch
        const poolDataProxy = await getCoordinatorPoolDataProxy(this.coordinatorPoolProgram);
        const lastUpdatedEpoch = poolDataProxy.getLastUpdatedEpoch();
        // Use the previous epoch since the current one might not be complete
        targetEpoch = lastUpdatedEpoch > 0n ? lastUpdatedEpoch - 1n : 0n;
      }

      // Create staking statistics instance
      const statistics = new StakingStatistics(this.stakingProgram, this.coordinatorPoolProgram);

      // Get rewards for the epoch
      const rewards = await statistics.getRewardsPerCruncherForEpoch(targetEpoch);

      if (this.resolvedOptions.output === "json") {
        // JSON output
        this.output({
          epoch: targetEpoch.toString(),
          totalStakers: rewards.length,
          rewards: rewards.map((r: CruncherRewards) => ({
            address: r.address,
            selfRewards: r.selfRewards.toString(),
            delegateRewards: r.delegateRewards.toString(),
            totalRewards: r.totalRewards.toString(),
          })),
          summary: {
            totalSelfRewards: rewards
              .reduce((sum: bigint, r: CruncherRewards) => sum + r.selfRewards, 0n)
              .toString(),
            totalDelegateRewards: rewards
              .reduce((sum: bigint, r: CruncherRewards) => sum + r.delegateRewards, 0n)
              .toString(),
            totalRewards: rewards
              .reduce((sum: bigint, r: CruncherRewards) => sum + r.totalRewards, 0n)
              .toString(),
          },
        });
      } else {
        // Table display
        this.displayRewardsTable(targetEpoch, rewards);
      }

      this.displayActionComplete("Epoch Rewards fetched");
    } catch (error) {
      this.handleError(error);
    }
  }

  private displayRewardsTable(
    epoch: bigint,
    rewards: {
      address: string;
      selfRewards: bigint;
      delegateRewards: bigint;
      totalRewards: bigint;
    }[]
  ): void {
    // Header
    console.log(chalk.cyan.bold(`\n📊 Rewards for Epoch ${epoch}`));
    console.log(chalk.gray("═".repeat(100)));

    if (rewards.length === 0) {
      console.log(chalk.yellow("\nNo rewards found for this epoch."));
      return;
    }

    // Calculate totals
    const totalSelfRewards = rewards.reduce((sum, r) => sum + r.selfRewards, 0n);
    const totalDelegateRewards = rewards.reduce((sum, r) => sum + r.delegateRewards, 0n);
    const totalRewards = rewards.reduce((sum, r) => sum + r.totalRewards, 0n);

    // Summary table
    console.log(chalk.cyan.bold("\n📈 Summary"));
    const summaryTable = createTable({ colWidths: [30, 30] });
    summaryTable.push(
      [chalk.yellow("Total Stakers"), chalk.white(rewards.length.toString())],
      [chalk.yellow("Total Self Rewards"), chalk.green(formatCrunch(totalSelfRewards) + " CRNCH")],
      [
        chalk.yellow("Total Delegate Rewards"),
        chalk.blue(formatCrunch(totalDelegateRewards) + " CRNCH"),
      ],
      [chalk.yellow("Total Rewards"), chalk.magenta(formatCrunch(totalRewards) + " CRNCH")]
    );
    console.log(summaryTable.toString());

    // Rewards table
    console.log(chalk.cyan.bold("\n👤 Rewards by Staker"));
    console.log(chalk.gray("─".repeat(100)));

    const rewardsTable = createTable({
      colWidths: [50, 18, 18, 18],
      head: [
        chalk.yellow("Staker Address"),
        chalk.yellow("Self Rewards"),
        chalk.yellow("Delegate"),
        chalk.yellow("Total"),
      ],
    });

    for (const reward of rewards) {
      // Truncate address for display
      const shortAddress = reward.address.slice(0, 8) + "..." + reward.address.slice(-8);

      rewardsTable.push([
        chalk.white(shortAddress),
        chalk.green(formatCrunch(reward.selfRewards)),
        chalk.blue(formatCrunch(reward.delegateRewards)),
        chalk.magenta(formatCrunch(reward.totalRewards)),
      ]);
    }

    console.log(rewardsTable.toString());

    // Footer with note
    console.log(chalk.gray("\nNote: Rewards are shown in CRNCH tokens"));
  }
}
