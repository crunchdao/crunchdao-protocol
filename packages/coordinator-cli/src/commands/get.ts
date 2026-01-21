import chalk from "chalk";
import { PublicKey } from "@solana/web3.js";
import {
  getCoordinator,
  getCoordinatorPoolData,
  getCoordinatorAddress,
  CoordinatorPoolDataProxy,
  formatCrunch,
} from "@crunchdao/sdk";
import {
  BaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";

// FRAC_64_MULTIPLIER from the coordinator pool program (9 decimal places)
const FRAC_64_MULTIPLIER = 1_000_000_000n;

// Hotkey seed constant (matches the program)
const SMP_HOTKEY_SEED = "smp_hotkey";

export class GetCommand extends BaseCommand {
  async execute(owner?: string): Promise<void> {
    try {
      const ownerAddress = owner ? owner : this.provider.wallet.publicKey.toBase58();
      const ownerPubkey = new PublicKey(ownerAddress);

      // Get coordinator data
      const coordinator = await getCoordinator(this.coordinatorProgram, ownerPubkey);

      // Get coordinator pool data to check registration
      const poolData = await getCoordinatorPoolData(this.coordinatorPoolProgram);

      // Check if coordinator is registered in pool
      const coordinatorIndex = poolData.coordinators.findIndex((c) => c.equals(ownerPubkey));
      const isRegistered = coordinatorIndex !== -1;

      // Get coordinator address
      const coordinatorAddress = getCoordinatorAddress(ownerPubkey);

      // Get hotkey info
      const [hotkeyPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(SMP_HOTKEY_SEED), ownerPubkey.toBuffer()],
        this.coordinatorProgram.programId
      );
      const hotkey = await this.coordinatorProgram.account.smpHotkey.fetchNullable(hotkeyPDA);

      // Format state with color
      const stateStr = Object.keys(coordinator.state)[0];
      const stateFormatted =
        stateStr === "approved"
          ? chalk.green("Approved")
          : stateStr === "pending"
          ? chalk.yellow("Pending")
          : stateStr === "rejected"
          ? chalk.red("Rejected")
          : chalk.gray(stateStr);

      console.log(chalk.bold("\nCoordinator Details\n"));

      const table = createTableWithoutBorders();
      table.push(
        [chalk.yellow("Name:"), chalk.white(coordinator.name)],
        [chalk.yellow("State:"), stateFormatted],
        [
          chalk.yellow("Address:"),
          formatAddressWithLink(coordinatorAddress.toBase58(), this.network),
        ],
        [chalk.yellow("Owner:"), formatAddressWithLink(ownerPubkey.toBase58(), this.network)]
      );
      console.log(table.toString());

      // Hotkey info
      console.log(chalk.bold("\nHotkey\n"));

      const hotkeyTable = createTableWithoutBorders();
      if (hotkey) {
        hotkeyTable.push(
          [chalk.yellow("Status:"), chalk.green("Configured")],
          [chalk.yellow("Hotkey:"), formatAddressWithLink(hotkey.hotkey.toBase58(), this.network)],
          [chalk.yellow("Account:"), formatAddressWithLink(hotkeyPDA.toBase58(), this.network)]
        );
      } else {
        hotkeyTable.push([chalk.yellow("Status:"), chalk.gray("Not configured")]);
      }
      console.log(hotkeyTable.toString());

      // Pool registration info
      console.log(chalk.bold("\nPool Registration\n"));

      const poolTable = createTableWithoutBorders();
      poolTable.push([
        chalk.yellow("Registered:"),
        isRegistered ? chalk.green("Yes") : chalk.red("No"),
      ]);

      if (isRegistered) {
        const emissionConfig = poolData.coordinatorEmissionsConfig[coordinatorIndex];

        // Convert to percentages for display
        const coordinatorPct =
          (Number(emissionConfig.coordinatorPct) / Number(FRAC_64_MULTIPLIER)) * 100;
        const stakerPct = (Number(emissionConfig.stakerPct) / Number(FRAC_64_MULTIPLIER)) * 100;
        const crunchFundPct =
          (Number(emissionConfig.crunchFundPct) / Number(FRAC_64_MULTIPLIER)) * 100;

        poolTable.push(
          [chalk.yellow("Pool Index:"), chalk.white(coordinatorIndex.toString())],
          [chalk.yellow("Coordinator %:"), chalk.white(`${coordinatorPct.toFixed(2)}%`)],
          [chalk.yellow("Staker %:"), chalk.white(`${stakerPct.toFixed(2)}%`)],
          [chalk.yellow("Crunch Fund %:"), chalk.white(`${crunchFundPct.toFixed(2)}%`)]
        );
      }
      console.log(poolTable.toString());

      // Staking stats (only if registered in pool)
      if (isRegistered) {
        console.log(chalk.bold("\nStaking Stats\n"));

        const poolProxy = await CoordinatorPoolDataProxy.createCoordinatorPoolDataProxy(
          this.coordinatorPoolProgram
        );
        const stakedAmounts = poolProxy.getStakedAmountsForCoordinator(ownerPubkey);

        const stakingTable = createTableWithoutBorders();
        stakingTable.push(
          [chalk.yellow("Self Stake:"), chalk.white(`${formatCrunch(stakedAmounts.self)} CRNCH`)],
          [
            chalk.yellow("Delegated Stake:"),
            chalk.white(`${formatCrunch(stakedAmounts.delegated)} CRNCH`),
          ],
          [
            chalk.yellow("Total Stake:"),
            chalk.cyan(`${formatCrunch(stakedAmounts.self + stakedAmounts.delegated)} CRNCH`),
          ]
        );
        console.log(stakingTable.toString());
      }

      console.log("");
    } catch (error) {
      this.handleError(error);
    }
  }
}
