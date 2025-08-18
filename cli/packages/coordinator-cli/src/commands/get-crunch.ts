import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { BaseCommand } from "../../../../shared/index";
import { formatAddressWithLink } from "../../../../shared/utils";
import { createTable } from "../../../../shared/utils/table-utils";
import chalk from "chalk";

export class GetCrunchCommand extends BaseCommand {

  private getCrunchService() {
    return CrunchServiceWithContext({
      program: this.program,
    });
  }

  private displayCrunchInfo(data: any) {
    // Header with crunch name
    console.log(chalk.cyan.bold(`\nCrunch: ${data.name}`));
    console.log(chalk.gray('═'.repeat(80)));

    // Main info table
    const mainTable = createTable({colWidths: [25, 55]});

    mainTable.push(
      [chalk.yellow('Address'), formatAddressWithLink(data.address, this.network)],
      [chalk.yellow('Status'), this.formatStatus(data.state)],
      [chalk.yellow('Total Payout'), chalk.green(data.payoutAmount)],
      [chalk.yellow('Participants'), chalk.white(data.participantCount.toString())],
      [chalk.yellow('Max Models/Cruncher'), chalk.white(data.maxModelsPerCruncher.toString())],
      [chalk.yellow('Total Checkpoints'), chalk.white(data.checkpointsTotal.toString())],
      [chalk.yellow('Last Checkpoint'), chalk.white(`#${data.lastCheckpointIndex}`)]
    );

    console.log(mainTable.toString());

    // Current checkpoint section
    if (data.currentCheckpoint) {
      console.log(chalk.cyan.bold('\nCurrent Checkpoint'));
      console.log(chalk.gray('─'.repeat(60)));
      
      const checkpointTable = createTable({colWidths: [20, 60]});

      checkpointTable.push(
        [chalk.yellow('Index'), chalk.white(data.currentCheckpoint.index.toString())],
        [chalk.yellow('Status'), this.formatCheckpointStatus(data.currentCheckpoint.status)],
        [chalk.yellow('Created'), chalk.white(new Date(data.currentCheckpoint.timestamp).toLocaleString())],
        [chalk.yellow('Prizes Count'), chalk.white(data.currentCheckpoint.prizesCount.toString())],
        [chalk.yellow('Total Prizes'), chalk.green(`${data.currentCheckpoint.totalPrizeAmount} USDC`)],
        [chalk.yellow('Address'), formatAddressWithLink(data.currentCheckpoint.address, this.network)]
      );

      console.log(checkpointTable.toString());
    }

    // Participants section
    if (data.participantCount > 0) {
      console.log(chalk.cyan.bold('\nParticipants'));
      console.log(chalk.gray('─'.repeat(50)));
      
      const participantTable = createTable({colWidths: [5, 75]});

      data.participants.slice(0, 10).forEach((participant: string, index: number) => {
        participantTable.push([
          chalk.white((index + 1).toString()),
          formatAddressWithLink(participant, this.network)
        ]);
      });

      if (data.participants.length > 10) {
        participantTable.push([
          chalk.gray('...'),
          chalk.gray(`and ${data.participants.length - 10} more`)
        ]);
      }

      console.log(participantTable.toString());
    }

    // Footer with vault info
    console.log(chalk.cyan.bold('\nReward Vault'));
    console.log(chalk.gray('─'.repeat(40)));
    console.log(formatAddressWithLink(data.rewardVault, this.network));
    
    console.log(chalk.gray('\n' + '═'.repeat(80)));
  }

  private formatStatus(status: string): string {
    switch (status.toLowerCase()) {
      case 'created':
        return chalk.blue('🔵 Created');
      case 'started':
        return chalk.green('🟢 Started');
      case 'ended':
        return chalk.red('🔴 Ended');
      default:
        return chalk.white(`⚪ ${status}`);
    }
  }

  private formatCheckpointStatus(status: string): string {
    switch (status.toLowerCase()) {
      case 'loadedprizes':
        return chalk.green('Loaded Prizes');
      case 'processing':
        return chalk.yellow('Processing');
      case 'finished':
        return chalk.green('Finished');
      default:
        return chalk.white(`${status}`);
    }
  }

  async execute(name: string): Promise<void> {
    if (!name) {
      console.error("Error: Name parameter is required");
      process.exit(400);
    }

    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.program,
    });

    try {
      const crunchService = this.getCrunchService();
      const crunch = await crunchService.getCrunch(name);
      
      // Get additional information
      const crunchAddress = crunchAccountService.getCrunchAddress(name);
      const fullCrunchAccount = await crunchAccountService.getCrunch(crunchAddress);
      
      // Get current checkpoint if available  
      let currentCheckpoint = null;
      let allCheckpoints = [];
      
      try {
        const checkpoint = await crunchAccountService.getCurrentCheckpoint(crunchAddress);
        if (checkpoint && checkpoint.account) {
          currentCheckpoint = {
            address: checkpoint.address.toBase58(),
            index: checkpoint.account.index,
            status: Object.keys(checkpoint.account.status)[0],
            timestamp: new Date(Number(checkpoint.account.timestamp) * 1000).toISOString(),
            prizesCount: checkpoint.account.prizes.length,
            totalPrizeAmount: checkpoint.account.prizes.reduce((sum, prize) => sum + Number(prize.prize), 0) / 1_000_000, // Convert from micro USDC
          };
        }
      } catch (e) {
        // Checkpoint doesn't exist or RPC error, which is fine
        console.warn("⚠️  Could not fetch current checkpoint (RPC may be limited)");
      }

      // Get checkpoints count (with fallback for RPC errors)
      try {
        allCheckpoints = await crunchAccountService.getCheckpointsForCrunch(crunchAddress);
      } catch (e) {
        console.warn("⚠️  Could not fetch checkpoint history (RPC may be limited)");
        allCheckpoints = [];
      }
      
      // Format state for display
      const stateKey = Object.keys(crunch.state)[0];
      const stateDisplay = stateKey.charAt(0).toUpperCase() + stateKey.slice(1);

      const enhancedOutput = {
        // Basic crunch information
        name: crunch.name,
        address: crunchAddress.toBase58(),
        state: stateDisplay,
        
        // Financial information
        payoutAmount: `${crunch.payoutAmount} USDC`,
        rewardVault: crunch.rewardVault.toBase58(),
        
        // Competition settings
        maxModelsPerCruncher: crunch.maxModelsPerCruncher,
        
        // Participant information
        participantCount: fullCrunchAccount.crunchers.length,
        participants: fullCrunchAccount.crunchers.map(p => p.toBase58()),
        
        // Checkpoint information
        checkpointsTotal: allCheckpoints.length,
        lastCheckpointIndex: crunch.lastCheckpointIndex,
        currentCheckpoint,
        
        // Raw data (for debugging/advanced users)
        raw: {
          name: crunch.name,
          rewardVault: crunch.rewardVault.toBase58(),
          state: crunch.state,
          lastCheckpointIndex: crunch.lastCheckpointIndex,
          maxModelsPerCruncher: crunch.maxModelsPerCruncher,
          payoutAmount: crunch.payoutAmount
        }
      };

      // Create beautiful table output
      this.displayCrunchInfo(enhancedOutput);
    } catch (error) {
      if (error instanceof Error && error.message.includes("Account does not exist")) {
        console.error("Error: Crunch not found");
        process.exit(404);
      }
      throw error;
    }
  }
}