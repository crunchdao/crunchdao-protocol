import { BaseCommand, createTable, tableHeader } from "@crunchdao/shared-cli";
import {
  StakingClient,
  epochToDate,
  getCurrentEpoch,
  getPositionState,
  getPositionStateName,
  formatCrunch,
} from "@crunchdao/sdk";
import chalk from "chalk";

export class GetPositionsCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const stakingClient = new StakingClient({
        connection: this.provider.connection,
        wallet: this.provider.wallet,
      });

      const positionsData = await stakingClient.getStakingPositions();
      if (!positionsData) {
        console.log(chalk.yellow("No staking positions account found. Have you created one yet?"));
        return;
      }
      const positions = positionsData.getPositions();
      const currentEpoch = await getCurrentEpoch(this.provider.connection, this.network);

      if (this.resolvedOptions.output === "json") {
        this.output({
          positions: positions.map((p, i) => {
            const state = getPositionState(p, currentEpoch);
            return {
              index: i,
              amount: p.amount.toString(),
              coordinatorPool: p.targetWithParameters.coordinatorPool,
              state: getPositionStateName(state),
              stateValue: state,
              activationEpoch: p.activationEpoch.toString(),
              activationDate: epochToDate(p.activationEpoch, this.network).toISOString(),
            };
          }),
          currentEpoch: currentEpoch.toString(),
        });
      } else {
        console.log(chalk.cyan.bold("\n📊 Your Staking Positions"));
        console.log(chalk.gray("═".repeat(100)));
        console.log(`Current Epoch: ${currentEpoch}\n`);

        const table = createTable({
          colWidths: [8, 20, 15, 50, 28],
        });

        table.push([
          tableHeader("Index"),
          tableHeader("Amount (CRNCH)"),
          tableHeader("State"),
          tableHeader("Coordinator"),
          tableHeader("Activation (Epoch)"),
        ]);

        positions.forEach((position, index) => {
          if (position.amount === 0n) return;

          const state = getPositionState(position, currentEpoch);
          const stateName = getPositionStateName(state);
          const amount = formatCrunch(position.amount);
          const coordinator =
            position.targetWithParameters.coordinatorPool?.coordinator?.toBase58() || "N/A";
          const activationDate = epochToDate(
            position.activationEpoch,
            this.network
          ).toLocaleDateString();
          const activationDisplay = `${activationDate} (${position.activationEpoch})`;

          table.push([
            chalk.white(index.toString()),
            chalk.green(amount),
            chalk.cyan(stateName),
            chalk.gray(coordinator.slice(0, 8) + "..." + coordinator.slice(-8)),
            chalk.white(activationDisplay),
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
