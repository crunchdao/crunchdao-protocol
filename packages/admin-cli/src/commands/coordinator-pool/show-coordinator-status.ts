import { BaseCommand, createTable, formatAddressWithLink } from "@crunchdao/shared-cli";
import {
  SEASONS_SEED,
  formatCrunch,
  getCoordinatorPoolConfig,
  getCoordinatorPoolDataProxy,
  getNetworkConstants,
} from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";
import chalk from "chalk";

export class ShowCoordinatorStatusCommand extends BaseCommand {
  async execute(coordinatorAddress: string): Promise<void> {
    try {
      const coordinator = new PublicKey(coordinatorAddress);
      const poolConfig = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);
      const poolData = await getCoordinatorPoolDataProxy(this.coordinatorPoolProgram);
      const snapshot = await poolData.getData();

      const index = snapshot.coordinators.findIndex((pk) => pk.equals(coordinator));

      if (index === -1) {
        throw new Error(`Coordinator ${coordinator.toBase58()} not found in the pool`);
      }

      const delegationState = snapshot.delState[index]!;
      const selfDelegationState = snapshot.selfDelState[index]!;

      const totalSelfStake =
        selfDelegationState.totalDelegation + selfDelegationState.deltaDelegation;
      const delegatedStake = delegationState.totalDelegation + delegationState.deltaDelegation;

      const meetsSelfRequirement = totalSelfStake >= poolConfig.coordinatorMinActivationSelfstake;
      const meetsDelegationRequirement = delegatedStake >= poolConfig.coordinatorMinActiveStake;
      const isActive = meetsSelfRequirement && meetsDelegationRequirement;

      const { activeSeasonIndex, lockedToActiveSeason, currentEpoch } =
        await this.getSeasonLockStatus(index);

      if (this.resolvedOptions.output === "json") {
        this.output({
          coordinator: coordinator.toBase58(),
          totalSelfStake: totalSelfStake.toString(),
          delegatedStake: delegatedStake.toString(),
          minActivationSelfStake: poolConfig.coordinatorMinActivationSelfstake.toString(),
          minActiveStake: poolConfig.coordinatorMinActiveStake.toString(),
          meetsActivationSelfStake: meetsSelfRequirement,
          meetsMinActiveStake: meetsDelegationRequirement,
          active: isActive,
          currentEpoch,
          activeSeasonIndex,
          lockedToActiveSeason,
        });
        return;
      }

      const summaryTable = createTable({ colWidths: [30, 50] });
      summaryTable.push(
        [chalk.yellow("Coordinator"), formatAddressWithLink(coordinator.toBase58(), this.network)],
        [chalk.yellow("Active"), isActive ? chalk.green("Yes") : chalk.red("No")]
      );
      console.log(summaryTable.toString());

      const stakeTable = createTable({ colWidths: [35, 25, 25, 25] });
      stakeTable.push(
        [
          chalk.cyan("Metric"),
          chalk.cyan("Value"),
          chalk.cyan("Requirement"),
          chalk.cyan("Meets Requirement"),
        ],
        [
          "Total Self Stake",
          chalk.green(`${formatCrunch(totalSelfStake)} CRNCH`),
          chalk.gray(`${formatCrunch(poolConfig.coordinatorMinActivationSelfstake)} CRNCH`),
          meetsSelfRequirement ? chalk.green("Yes") : chalk.red("No"),
        ],
        [
          "Delegated Stake",
          chalk.green(`${formatCrunch(delegatedStake)} CRNCH`),
          chalk.gray(`${formatCrunch(poolConfig.coordinatorMinActiveStake)} CRNCH`),
          meetsDelegationRequirement ? chalk.green("Yes") : chalk.red("No"),
        ]
      );

      console.log("\n" + stakeTable.toString());

      const seasonTable = createTable({ colWidths: [30, 30] });
      seasonTable.push(
        [chalk.yellow("Current Epoch"), currentEpoch?.toString() ?? chalk.gray("Unknown")],
        [
          chalk.yellow("Active Season"),
          activeSeasonIndex !== null ? `Season ${activeSeasonIndex}` : chalk.gray("None"),
        ],
        [
          chalk.yellow("Locked To Active Season"),
          activeSeasonIndex === null
            ? chalk.gray("N/A")
            : lockedToActiveSeason
            ? chalk.green("Yes")
            : chalk.red("No"),
        ]
      );
      console.log("\n" + seasonTable.toString());
    } catch (error) {
      this.handleError(error);
    }
  }

  private async getSeasonLockStatus(coordinatorIndex: number) {
    try {
      const [seasonsPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(SEASONS_SEED)],
        this.coordinatorPoolProgram.programId
      );
      const seasonsAccount = await this.coordinatorPoolProgram.account.seasons.fetch(seasonsPDA);
      const slot = await this.provider.connection.getSlot();
      const blockTime = await this.provider.connection.getBlockTime(slot);
      const { EPOCH_DURATION } = getNetworkConstants(this.network);
      const currentEpoch = blockTime ? Math.floor(blockTime / Number(EPOCH_DURATION)) : null;

      if (!currentEpoch) {
        return {
          currentEpoch,
          activeSeasonIndex: null,
          lockedToActiveSeason: false,
        };
      }

      for (let i = 0; i < seasonsAccount.seasons.length; i++) {
        const season = seasonsAccount.seasons[i];
        const startEpoch = Number(season.startEpoch);
        const endEpoch = Number(season.endEpoch);

        if (startEpoch <= currentEpoch && endEpoch >= currentEpoch) {
          const locked = season.coordinators.some(
            (value: any) => Number(value) === coordinatorIndex
          );
          return {
            currentEpoch,
            activeSeasonIndex: i,
            lockedToActiveSeason: locked,
          };
        }
      }

      return {
        currentEpoch,
        activeSeasonIndex: null,
        lockedToActiveSeason: false,
      };
    } catch {
      return {
        currentEpoch: null,
        activeSeasonIndex: null,
        lockedToActiveSeason: false,
      };
    }
  }
}
