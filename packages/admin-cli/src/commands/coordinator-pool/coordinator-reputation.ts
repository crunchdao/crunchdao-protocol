import { BN } from "@coral-xyz/anchor";
import { BaseCommand } from "@crunchdao/shared-cli";
import { createTable, formatAddressWithLink } from "@crunchdao/shared-cli";
import { getCoordinatorPoolConfig } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";
import chalk from "chalk";

const EMPTY_PUBKEY = PublicKey.default;
export const DEFAULT_MINIMUM_CHECKPOINTS = 3;

type RuleContext = {
  coordinator: PublicKey;
  index: number;
  currentEpochCheckpointCount: number;
};

type ReputationRule = {
  id: string;
  description: string;
  evaluate: (context: RuleContext) => string | null;
};

type CoordinatorReputationRecord = {
  index: number;
  coordinator: string;
  currentEpochCheckpointCount: number;
  triggeredRules: string[];
};

const buildMinimumCheckpointRule = (threshold: number): ReputationRule => ({
  id: "minimum-checkpoints",
  description: `Coordinator must have at least ${threshold} checkpoint(s) recorded during the last processed epoch`,
  evaluate: ({ currentEpochCheckpointCount }: RuleContext) => {
    if (currentEpochCheckpointCount >= threshold) {
      return null;
    }
    return `Only ${currentEpochCheckpointCount} checkpoint(s) recorded in the last processed epoch (minimum ${threshold})`;
  },
});

const toNumber = (value: BN | number | undefined): number => {
  if (value === undefined) {
    return 0;
  }
  return typeof value === "number" ? value : value.toNumber();
};

export class CoordinatorReputationCommand extends BaseCommand {
  async execute(minCheckpointThreshold: number = DEFAULT_MINIMUM_CHECKPOINTS): Promise<void> {
    try {
      const threshold = Math.max(0, minCheckpointThreshold);
      this.displayAction("Running coordinator reputation audit");

      const config = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);
      const [emissionBuffer, poolData] = await Promise.all([
        this.coordinatorPoolProgram.account.emissionCheckpointsBuffer.fetch(
          config.emissionCheckpointsBuffer
        ),
        this.coordinatorPoolProgram.account.coordinatorPoolData.fetch(config.coordinatorPoolData),
      ]);
      const lastUpdatedEpoch = toNumber(poolData.lastUpdatedEpoch);

      const checkpointsMatrix = emissionBuffer.checkpointEvents.checkpoints as Array<
        Array<{ epoch: BN | number }>
      >;

      const rules: ReputationRule[] = [buildMinimumCheckpointRule(threshold)];

      const records: CoordinatorReputationRecord[] = poolData.coordinators
        .map((coordinator: PublicKey, index: number) => {
          if (!coordinator || coordinator.equals(EMPTY_PUBKEY)) {
            return null;
          }

          const checkpointsForCoordinator = checkpointsMatrix[index] || [];
          const currentEpochCheckpointCount = checkpointsForCoordinator.reduce(
            (count, checkpoint) => {
              const epochValue = toNumber(checkpoint?.epoch);
              if (epochValue === 0) {
                return count;
              }
              return epochValue === lastUpdatedEpoch ? count + 1 : count;
            },
            0
          );
          const context: RuleContext = {
            coordinator,
            index,
            currentEpochCheckpointCount,
          };
          const triggeredRules = rules
            .map((rule) => rule.evaluate(context))
            .filter((message): message is string => message !== null);

          return {
            index,
            coordinator: coordinator.toBase58(),
            currentEpochCheckpointCount,
            triggeredRules,
          };
        })
        .filter((record): record is CoordinatorReputationRecord => record !== null);

      const warningRecords = records.filter((record) => record.triggeredRules.length > 0);

      if (this.resolvedOptions.output === "json") {
        this.output({
          minCheckpointThreshold: threshold,
          lastUpdatedEpoch,
          ruleCount: rules.length,
          totalCoordinators: records.length,
          warnings: warningRecords,
          results: records,
        });
      } else {
        this.renderTable(records, threshold, lastUpdatedEpoch);
        this.renderWarnings(warningRecords, rules.length, threshold, lastUpdatedEpoch);
      }

      this.displayActionComplete("Coordinator reputation audit complete");
    } catch (error) {
      console.error("❌ Error running coordinator reputation audit:", error);
      throw error;
    }
  }

  private renderTable(
    records: CoordinatorReputationRecord[],
    threshold: number,
    lastUpdatedEpoch: number
  ): void {
    if (records.length === 0) {
      console.log(
        chalk.gray(
          "No active coordinators found. Add coordinators to the pool before running the audit."
        )
      );
      return;
    }

    console.log(chalk.gray(`Last processed epoch: ${lastUpdatedEpoch}`));

    const table = createTable({ colWidths: [6, 42, 18, 20, 40] });
    table.push([
      chalk.yellow("Idx"),
      chalk.yellow("Coordinator"),
      chalk.yellow("Epoch Checkpoints"),
      chalk.yellow("Required"),
      chalk.yellow("Status / Notes"),
    ]);

    records.forEach((record) => {
      const status =
        record.triggeredRules.length === 0 ? chalk.green("OK") : chalk.yellow("Warning");
      const notes =
        record.triggeredRules.length === 0 ? chalk.gray("—") : record.triggeredRules.join("; ");

      table.push([
        chalk.white(record.index.toString()),
        formatAddressWithLink(record.coordinator, this.network),
        chalk.white(record.currentEpochCheckpointCount.toString()),
        chalk.white(threshold.toString()),
        `${status} ${notes}`,
      ]);
    });

    console.log(table.toString());
  }

  private renderWarnings(
    warnings: CoordinatorReputationRecord[],
    ruleCount: number,
    threshold: number,
    lastUpdatedEpoch: number
  ): void {
    if (warnings.length === 0) {
      console.log(
        chalk.green(
          `All coordinators satisfied the checkpoint rule for epoch ${lastUpdatedEpoch} (minimum ${threshold} checkpoint(s)).`
        )
      );
      return;
    }

    console.log(
      chalk.yellow(
        `\n⚠️  ${warnings.length} coordinator(s) failed at least one of ${ruleCount} rule(s):`
      )
    );

    warnings.forEach((record) => {
      record.triggeredRules.forEach((message) => {
        console.log(
          `${chalk.yellow("•")} [${record.index}] ${record.coordinator}: ${chalk.red(message)}`
        );
      });
    });
  }
}
