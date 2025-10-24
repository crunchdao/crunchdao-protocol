import { BaseCommand, createTable } from "@crunchdao/shared-cli";
import { StakingClient, epochToDate, getCurrentEpoch, getPositionState } from "@crunchdao/sdk";
import chalk from "chalk";

export class GetPositionsCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const stakingClient = new StakingClient({
        connection: this.provider.connection,
        wallet: this.provider.wallet,
      });

      const positions = await stakingClient.getUserPositionsAccount();
      const currentEpoch = await getCurrentEpoch(this.provider.connection);

      if (this.resolvedOptions.output === "json") {
        this.output({
          positions: positions.positions.map((p, i) => ({
            index: i,
            crnchStaked: p.crnchStaked.toString(),
            lockedUntilEpoch: p.lockedUntilEpoch.toString(),
            coordinatorPool: p.targetWithParameters.coordinatorPool,
            state: getPositionState(p, currentEpoch),
            unlockDate: epochToDate(p.lockedUntilEpoch).toISOString(),
          })),
          currentEpoch,
        });
      } else {
        console.log(chalk.cyan.bold("\n📊 Your Staking Positions"));
        console.log(chalk.gray("═".repeat(100)));
        console.log(`Current Epoch: ${currentEpoch}\n`);

        const table = createTable({
          colWidths: [8, 20, 15, 50, 15],
        });

        table.push([
          chalk.yellow("Index"),
          chalk.yellow("Amount (CRNCH)"),
          chalk.yellow("State"),
          chalk.yellow("Coordinator"),
          chalk.yellow("Unlock Date"),
        ]);

        positions.positions.forEach((position, index) => {
          if (position.crnchStaked === 0n) return;

          const state = getPositionState(position, currentEpoch);
          const amount = (Number(position.crnchStaked) / 1e9).toFixed(2);
          const coordinator =
            position.targetWithParameters.coordinatorPool?.coordinator?.toBase58() || "N/A";
          const unlockDate = epochToDate(position.lockedUntilEpoch).toLocaleDateString();

          table.push([
            chalk.white(index.toString()),
            chalk.green(amount),
            chalk.cyan(state),
            chalk.gray(coordinator.slice(0, 8) + "..." + coordinator.slice(-8)),
            chalk.white(unlockDate),
          ]);
        });

        console.log(table.toString());
        console.log();
      }
    } catch (error) {
      console.error("❌ Error getting positions:", error);
      throw error;
    }
  }
}
