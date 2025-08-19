import * as fs from "fs";
import { CrunchServiceWithContext, ModelNotFoundError, NoModelsRegisteredError } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { readPrizeJsonFile, formatAddressWithLink } from "../../../../shared/utils";
import { createTable } from "../../../../shared/utils/table-utils";
import { EnhancedBaseCommand } from "../../../../shared/output";
import chalk from "chalk";

const MAX_PRIZES_BATCH_SIZE = 15;

export class CheckpointCommand extends EnhancedBaseCommand {
  
  private displayCheckpointInfo(data: any, crunchName: string, isCurrent: boolean = false) {
    // Header with checkpoint title
    const title = isCurrent ? `Current Checkpoint for: ${crunchName}` : `Checkpoint #${data.account.index} for: ${crunchName}`;
    console.log(chalk.cyan.bold(`\n${title}`));
    console.log(chalk.gray('═'.repeat(80)));

    // Main checkpoint table
    const mainTable = createTable({colWidths: [25, 55]});

    mainTable.push(
      [chalk.yellow('Address'), formatAddressWithLink(data.address, this.network)],
      [chalk.yellow('Index'), chalk.white(data.account.index.toString())],
      [chalk.yellow('Status'), this.formatCheckpointStatus(data.account.status)],
      [chalk.yellow('Created'), chalk.white(data.account.timestampDate)],
      [chalk.yellow('Timestamp'), chalk.gray(data.account.timestamp.toString())],
      [chalk.yellow('Total Prizes'), chalk.green(data.account.prizes.length.toString())],
      [chalk.yellow('Crunch'), formatAddressWithLink(data.account.crunch, this.network)],
      [chalk.yellow('Coordinator'), formatAddressWithLink(data.account.coordinator, this.network)]
    );

    console.log(mainTable.toString());

    // Prizes section
    if (data.account.prizes.length > 0) {
      console.log(chalk.cyan.bold('\nPrizes'));
      console.log(chalk.gray('─'.repeat(60)));
      
      const prizesTable = createTable({colWidths: [5, 15, 15, 10]});
      prizesTable.push([
        chalk.yellow('#'),
        chalk.yellow('Amount'),
        chalk.yellow('Cruncher Index'),
        chalk.yellow('Claimed')
      ]);

      // Show up to 10 prizes
      const prizesToShow = Math.min(data.account.prizes.length, 10);
      for (let i = 0; i < prizesToShow; i++) {
        const prize = data.account.prizes[i];
        prizesTable.push([
          chalk.white((i + 1).toString()),
          chalk.green(`${(prize.prize / 1_000_000).toFixed(2)} USDC`), // Convert from micro USDC
          chalk.white(prize.cruncherIndex.toString()),
          prize.claimed ? chalk.green('✓ Yes') : chalk.red('✗ No')
        ]);
      }

      if (data.account.prizes.length > 10) {
        prizesTable.push([
          chalk.gray('...'),
          chalk.gray(`and ${data.account.prizes.length - 10} more`),
          '',
          ''
        ]);
      }

      console.log(prizesTable.toString());

      // Summary stats
      const totalAmount = data.account.prizes.reduce((sum: number, prize: any) => sum + prize.prize, 0);
      const claimedCount = data.account.prizes.filter((prize: any) => prize.claimed).length;
      
      console.log(chalk.cyan.bold('\nSummary'));
      console.log(chalk.gray('─'.repeat(40)));
      
      const summaryTable = createTable({colWidths: [20, 30]});
      summaryTable.push(
        [chalk.yellow('Total Amount'), chalk.green(`${(totalAmount / 1_000_000).toFixed(2)} USDC`)],
        [chalk.yellow('Claimed'), chalk.white(`${claimedCount}/${data.account.prizes.length}`)],
        [chalk.yellow('Remaining'), chalk.white(`${data.account.prizes.length - claimedCount}`)]
      );

      console.log(summaryTable.toString());
    }
    
    console.log(chalk.gray('\n' + '═'.repeat(80)));
  }

  private formatCheckpointStatus(status: string): string {
    switch (status.toLowerCase()) {
      case 'loadedprizes':
        return chalk.green('🟢 Loaded Prizes');
      case 'processing':
        return chalk.yellow('🟡 Processing');
      case 'finished':
        return chalk.blue('🔵 Finished');
      default:
        return chalk.white(`⚪ ${status}`);
    }
  }
  async create(crunchName: string, prizeFileName: string, dryrun: boolean = false): Promise<void> {
    try {
      const crunchService = CrunchServiceWithContext({
        program: this.program,
      });

      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.program,
      });

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const crunch = await crunchAccountService.getCrunch(crunchAddress);
      
      if (crunch.lastCheckpointIndex > 0) {
        const currentCheckpointAccountAndAddress =
          await crunchAccountService.getCurrentCheckpoint(crunchAddress);
        // Optional: Use checkpoint data if needed for validation
        // const checkpoint = currentCheckpointAccountAndAddress?.account;
      }

      // Check if prize file exists
      if (!prizeFileName) {
        const customError = this.createEnhancedError(
          "Prize file name is required",
          'PrizeFileRequiredError',
          'PRIZE_FILE_REQUIRED',
          {
            crunchName,
            suggestion: 'Provide a valid prize file path as argument'
          }
        );
        return this.handleError(customError);
      }

      if (!fs.existsSync(prizeFileName)) {
        const customError = this.createEnhancedError(
          `Prize file "${prizeFileName}" does not exist`,
          'PrizeFileNotFoundError',
          'PRIZE_FILE_NOT_FOUND',
          {
            crunchName,
            prizeFileName,
            suggestion: 'Check the file path and ensure the prize file exists'
          }
        );
        return this.handleError(customError);
      }

      let prizes: any[];
      try {
        prizes = readPrizeJsonFile(prizeFileName);
      } catch (error) {
        if (error.message.includes('Invalid JSON') || error.message.includes('Invalid prize format')) {
          const customError = this.createEnhancedError(
            `Prize file validation failed: ${error.message}`,
            'InvalidPrizeFileError',
            'INVALID_PRIZE_FILE_FORMAT',
            {
              prizeFileName,
              validationError: error.message,
              expectedFormat: 'Each line should contain: {"timestamp": number, "model": "string", "prize": number}. prizeId is optional.',
              suggestion: 'Check the prize file format and ensure all required fields are present with correct types'
            },
            error
          );
          return this.handleError(customError);
        }
        throw error; // Re-throw if it's a different type of error
      }
      
      const prizesToPayout = prizes.slice(0, MAX_PRIZES_BATCH_SIZE);
      if (!dryrun) {
        const output = await crunchService.checkpointInitialize(crunchName, prizesToPayout);
        this.success("Checkpoint created successfully", {
          crunchName,
          prizeFileName,
          prizesProcessed: prizesToPayout.length,
          totalPrizes: prizes.length,
          checkpointOutput: output
        });
      } else {
        this.success("Checkpoint creation validated (dry run)", {
          crunchName,
          prizeFileName,
          prizesProcessed: prizesToPayout.length,
          totalPrizes: prizes.length,
          dryrun: true
        });
      }
    } catch (error) {
      // Check for NoModelsRegisteredError first
      if (error instanceof NoModelsRegisteredError) {
        const customError = this.createEnhancedError(
          `No models registered for crunch "${crunchName}". At least one model must be registered before creating checkpoints.`,
          'NoModelsRegisteredForCrunchError',
          'NO_MODELS_REGISTERED_FOR_CRUNCH',
          {
            crunchName,
            prizeFileName
          },
          error
        );
        
        return this.handleError(customError);
      }
      
      // Check for ModelNotFoundError second
      if (error instanceof ModelNotFoundError) {
        const customError = this.createEnhancedError(
          `Model "${error.modelId}" does not exist in crunch "${crunchName}".`,
          'ModelNotFoundInPrizeFileError',
          'MODEL_NOT_FOUND_IN_PRIZE_FILE',
          {
            crunchName,
            modelId: error.modelId,
            prizeFileName
          },
          error
        );
        
        return this.handleError(customError);
      }
      
      this.handleTransactionError(error, crunchName);
    }
  }

  private transformCheckpointData(checkpoint: any) {
    return {
      address: checkpoint.address.toBase58(),
      account: {
        status: Object.keys(checkpoint.account.status)[0], // Extract the status key 
        crunch: checkpoint.account.crunch.toBase58(),
        coordinator: checkpoint.account.coordinator.toBase58(),
        index: checkpoint.account.index,
        timestamp: Number(checkpoint.account.timestamp), // Convert BigNum to number
        timestampDate: new Date(Number(checkpoint.account.timestamp) * 1000).toISOString(), // Human readable date
        prizes: checkpoint.account.prizes.map((prize: any) => ({
          prize: Number(prize.prize), // Convert BigNum to number
          cruncherIndex: prize.cruncherIndex,
          claimed: prize.claimed
        }))
        // Intentionally omitting bump field as requested
      }
    };
  }

  async getCurrent(crunchName: string): Promise<void> {
    try {
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.program,
      });

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const checkpoint = await crunchAccountService.getCurrentCheckpoint(crunchAddress);
      
      if (!checkpoint) {
        const customError = this.createEnhancedError(
          `No current checkpoint found for crunch "${crunchName}"`,
          'NoCurrentCheckpointError',
          'NO_CURRENT_CHECKPOINT',
          {
            crunchName,
            suggestion: 'Create a checkpoint first, see https://protocol.crunchdao.com/cli/coordinator#checkpoint-create'
          }
        );
        return this.handleError(customError);
      }

      // Transform the checkpoint data to be human-readable
      const transformedCheckpoint = this.transformCheckpointData(checkpoint);
      
      // Output based on format preference
      if(this.resolvedOptions.output === 'json') {
        this.output(transformedCheckpoint);
      } else {
        // Create beautiful table output
        this.displayCheckpointInfo(transformedCheckpoint, crunchName, true);
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }

  async getByIndex(crunchName: string, checkpointIndex: string): Promise<void> {
    try {
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.program,
      });

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const checkpointAddress = crunchAccountService.getCheckpointAddress(crunchAddress, Number(checkpointIndex));
      
      // Get the checkpoint account
      const checkpointAccount = await this.program.account.checkpoint.fetch(checkpointAddress);
      
      if (!checkpointAccount) {
        const customError = this.createEnhancedError(
          `Checkpoint #${checkpointIndex} not found for crunch "${crunchName}"`,
          'CheckpointNotFoundError',
          'CHECKPOINT_NOT_FOUND',
          {
            crunchName,
            checkpointIndex: Number(checkpointIndex),
            checkpointAddress: checkpointAddress.toBase58(),
            suggestion: 'Check if the checkpoint index is correct or if the checkpoint exists'
          }
        );
        return this.handleError(customError);
      }

      // Create the same structure as getCurrentCheckpoint returns
      const checkpoint = {
        address: checkpointAddress,
        account: checkpointAccount
      };

      // Transform the checkpoint data to be human-readable
      const transformedCheckpoint = this.transformCheckpointData(checkpoint);
      
      // Output based on format preference
      if(this.resolvedOptions.output === 'json') {
        this.output(transformedCheckpoint);
      } else {
        // Create beautiful table output
        this.displayCheckpointInfo(transformedCheckpoint, crunchName, false);
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }

  async getAddress(crunchName: string, checkpointIndex: string): Promise<void> {
    try {
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.program,
      });

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const checkpointAddress = crunchAccountService.getCheckpointAddress(crunchAddress, Number(checkpointIndex));
      
      this.success("Checkpoint address retrieved", {
        crunchName,
        checkpointIndex: Number(checkpointIndex),
        checkpointAddress: checkpointAddress.toBase58()
      });
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}