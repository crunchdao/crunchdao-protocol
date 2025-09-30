import { getAllCoordinators } from "../../../../../../lib/services/coordinator.service";
import log from "../../../../../../lib/utils/logging";
import { formatAddressWithLink, createTable } from "../../../../../shared/utils/";
import { BaseCommand } from "../../../../../shared/commands/base-command";
import chalk from "chalk";

export class ListCoordinatorsCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      log.info("Fetching all coordinators...");
      const coordinators = await getAllCoordinators(this.program);
      
      if (coordinators.length === 0) {
        console.log(chalk.yellow("\n⚠️  No coordinators found"));
        console.log(chalk.dim("No coordinators have been registered yet."));
        return;
      }

      this.displayCoordinators(coordinators);
    } catch (error) {
      log.error("Error fetching coordinators:", error);
      this.handleError(error);
    }
  }

  private displayCoordinators(coordinators: any[]): void {
    // Header
    console.log(chalk.cyan.bold(`\n👥 Coordinators (${coordinators.length} found)`));
    console.log(chalk.gray('═'.repeat(80)));

    // Create table with proper headers
    const table = createTable({
      head: [
        chalk.yellow('#'),
        chalk.yellow('Name'),
        chalk.yellow('State'),
        chalk.yellow('Authority Address'),
        chalk.yellow('Coordinator Address')
      ],
      colWidths: [4, 25, 12, 30, 30]
    });

    // Add coordinator data
    coordinators.forEach((coord, index) => {
      const coordinatorAccountPubkey = coord.publicKey.toBase58();
      const coordinatorData = coord.account;
      const state = Object.keys(coordinatorData.state)[0];
      
      table.push([
        chalk.white((index + 1).toString()),
        chalk.white(coordinatorData.name),
        this.formatState(state),
        formatAddressWithLink(coordinatorData.owner.toBase58(), this.network),
        formatAddressWithLink(coordinatorAccountPubkey, this.network)
      ]);
    });

    console.log(table.toString());
    
    // Footer with helpful info
    console.log(chalk.dim(`\n💡 Tip: Click the links to view accounts on Solscan`));
    console.log(chalk.gray('═'.repeat(80)));
  }

  private formatState(state: string): string {
    switch (state.toLowerCase()) {
      case 'active':
        return chalk.green('🟢 Active');
      case 'pending':
        return chalk.yellow('🟡 Pending');
      case 'approved':
        return chalk.green('✅ Approved');
      case 'inactive':
        return chalk.red('🔴 Inactive');
      default:
        return chalk.white(`⚪ ${state}`);
    }
  }
}