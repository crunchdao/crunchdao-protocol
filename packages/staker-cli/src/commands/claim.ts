import { BaseCommand } from "@crunchdao/shared-cli";
import { CoordinatorPoolServiceWithContext, getCoordinatorPoolDataProxy } from "@crunchdao/sdk";
import chalk from "chalk";

export class ClaimCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction("Claiming rewards from all coordinators");

      const coordinatorPoolService = CoordinatorPoolServiceWithContext({
        program: this.coordinatorPoolProgram,
      });

      // Get all coordinators
      const poolDataProxy = await getCoordinatorPoolDataProxy(this.coordinatorPoolProgram);
      const coordinators = await poolDataProxy.getCoordinators();

      console.log(`Found ${coordinators.length} coordinator(s)`);

      const results = await coordinatorPoolService.claimAll();

      if (this.resolvedOptions.output === "json") {
        this.output({
          claimedFrom: results.map((r) => ({
            coordinator: r.coordinator.toBase58(),
            signature: r.signature,
          })),
        });
      } else {
        console.log(chalk.green.bold(`\n✅ Claimed rewards from ${results.length} coordinator(s)`));
        results.forEach((result) => {
          console.log(
            `  ${chalk.cyan(result.coordinator.toBase58())}: ${chalk.gray(result.signature)}`
          );
        });
        console.log();
      }
    } catch (error) {
      console.error("❌ Error claiming rewards:", error);
      throw error;
    }
  }
}
