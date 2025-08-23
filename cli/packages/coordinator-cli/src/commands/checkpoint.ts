import * as fs from "fs";
import * as readline from "readline";
import { CrunchServiceWithContext, ModelNotFoundError, NoModelsRegisteredError } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { readPrizeJsonFile, formatAddressWithLink } from "../../../../shared/utils";
import { createTable } from "../../../../shared/utils/table-utils";
import { EnhancedBaseCommand } from "../../../../shared/output";
import chalk from "chalk";

const MAX_PRIZES_BATCH_SIZE = 80;

export class CheckpointCommand extends EnhancedBaseCommand {
  
  private async promptUserConfirmation(message: string): Promise<boolean> {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    return new Promise((resolve) => {
      rl.question(`${message} (y/N): `, (answer) => {
        rl.close();
        resolve(answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes');
      });
    });
  }

  private async displayCheckpointPreview(crunchName: string, prizes: any[]): Promise<void> {
    try {
      // Get crunch and model information for preview
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.program,
      });

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      
      // Get crunch models and account information
      let crunchModels = null;
      let crunchAccount = null;
      let modelIdToDetailsMap = new Map();
      
      try {
        crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);
        crunchAccount = await crunchAccountService.getCrunch(crunchAddress);
        
        // Build a map of model ID to model details for fast lookup
        for (const activeModel of crunchModels.account.models) {
          try {
            const modelAccount = await crunchAccountService.getModelByAddress(activeModel.modelKey);
            if (modelAccount?.id) {
              modelIdToDetailsMap.set(modelAccount.id, {
                cruncherIndex: activeModel.cruncherIndex,
                modelAddress: activeModel.modelKey,
                modelAccount
              });
            }
          } catch (e) {
            // Skip models we can't fetch
          }
        }
      } catch (e) {
        // If we can't fetch detailed info, show basic preview
        console.warn(chalk.yellow("⚠️  Unable to fetch detailed model information for preview"));
      }

      console.log(chalk.cyan.bold(`\nCheckpoint Preview for: ${crunchName}`));
      console.log(chalk.gray('═'.repeat(80)));

      const previewTable = createTable({colWidths: [5, 20, 25, 15]});
      previewTable.push([
        chalk.yellow('#'),
        chalk.yellow('Cruncher'),
        chalk.yellow('Model ID'),
        chalk.yellow('Payout (USDC)')
      ]);

      let totalPayout = 0;
      const prizesToShow = Math.min(prizes.length, MAX_PRIZES_BATCH_SIZE);

      for (let i = 0; i < prizesToShow; i++) {
        const prize = prizes[i];
        let cruncherName = 'Unknown';
        let modelId = prize.model || 'Unknown';

        // Look up model and cruncher information using the model ID
        if (crunchAccount && modelIdToDetailsMap.has(prize.model)) {
          try {
            const modelDetails = modelIdToDetailsMap.get(prize.model);
            const cruncherPubkey = crunchAccount.crunchers[modelDetails.cruncherIndex];
            
            // Try to get cruncher name using the same logic as get-crunch command
            try {
              // First try the wallet address directly (it might be the cruncher account)
              const accountInfo = await this.program.provider.connection.getAccountInfo(cruncherPubkey);
              if (accountInfo && accountInfo.data) {
                try {
                  const decoded = this.program.account.cruncher.coder.accounts.decode('cruncher', accountInfo.data);
                  cruncherName = decoded.name || 'Unknown';
                } catch (decodeError) {
                  // If that fails, try getting the derived cruncher address
                  try {
                    const cruncherAddress = crunchAccountService.getCruncherAddress(cruncherPubkey);
                    const cruncherAccountInfo = await this.program.provider.connection.getAccountInfo(cruncherAddress);
                    if (cruncherAccountInfo && cruncherAccountInfo.data) {
                      const cruncherDecoded = this.program.account.cruncher.coder.accounts.decode('cruncher', cruncherAccountInfo.data);
                      cruncherName = cruncherDecoded.name || 'Unknown';
                    }
                  } catch (e2) {
                    // Still couldn't get the name, leave as Unknown
                    cruncherName = `${cruncherPubkey.toString().slice(0, 8)}...`;
                  }
                }
              }
            } catch (e) {
              // Account fetch failed, use truncated address
              cruncherName = `${cruncherPubkey.toString().slice(0, 8)}...`;
            }
            
            // Use the model ID from the prize (should match the model account ID)
            modelId = prize.model;
          } catch (e) {
            // Use fallbacks
          }
        }

        // Convert prize amount - the prize file contains values in micro USDC
        const payoutAmount = prize.prize; // Convert from micro USDC
        totalPayout += payoutAmount;

        previewTable.push([
          chalk.white((i + 1).toString()),
          chalk.white(cruncherName.length > 18 ? cruncherName.slice(0, 18) + '..' : cruncherName),
          chalk.cyan(modelId.length > 23 ? modelId.slice(0, 23) + '..' : modelId),
          chalk.green(`${payoutAmount.toFixed(6)}`) // Show more decimal places for small amounts
        ]);
      }

      if (prizes.length > MAX_PRIZES_BATCH_SIZE) {
        const remainingPayout = prizes.slice(MAX_PRIZES_BATCH_SIZE).reduce((sum: number, p: any) => sum + p.prize, 0);
        previewTable.push([
          chalk.gray('...'),
          chalk.gray(`+${prizes.length - MAX_PRIZES_BATCH_SIZE} more`),
          '',
          chalk.gray(`+${remainingPayout.toFixed(6)}`)
        ]);
        totalPayout = prizes.reduce((sum: number, p: any) => sum + p.prize, 0);
      }

      console.log(previewTable.toString());

      // Summary
      console.log(chalk.cyan.bold('\nSummary'));
      console.log(chalk.gray('─'.repeat(40)));
      const summaryTable = createTable({colWidths: [20, 30]});
      summaryTable.push(
        [chalk.yellow('Total Prizes'), chalk.white(prizes.length.toString())],
        [chalk.yellow('Batch Size'), chalk.white(`${prizesToShow} (max ${MAX_PRIZES_BATCH_SIZE})`)],
        [chalk.yellow('Total Payout'), chalk.green(`${totalPayout.toFixed(6)} USDC`)]
      );
      console.log(summaryTable.toString());
      
      console.log(chalk.gray('═'.repeat(80)));
    } catch (error) {
      // If preview fails, show basic info
      console.log(chalk.cyan.bold(`\nCheckpoint Preview for: ${crunchName}`));
      console.log(chalk.gray('═'.repeat(40)));
      console.log(chalk.white(`Total Prizes: ${prizes.length}`));
      console.log(chalk.white(`Batch Size: ${Math.min(prizes.length, MAX_PRIZES_BATCH_SIZE)}`));
      const totalAmount = prizes.slice(0, MAX_PRIZES_BATCH_SIZE).reduce((sum: number, p: any) => sum + p.prize, 0);
      console.log(chalk.green(`Total Payout: ${totalAmount.toFixed(6)} USDC`));
      console.log(chalk.gray('═'.repeat(40)));
    }
  }

  private async displayPreparedPrizesPreview(
    crunchName: string,
    preparedPrizes: any[],
    originalPrizes: any[]
  ): Promise<void> {
    console.log(chalk.cyan.bold(`\nPrepared Prizes Preview for: ${crunchName}`));
    console.log(chalk.gray('═'.repeat(80)));

    const previewTable = createTable({colWidths: [5, 15, 12, 18, 25]});
    previewTable.push([
      chalk.yellow('#'),
      chalk.yellow('Amount (USDC)'),
      chalk.yellow('Cruncher Idx'),
      chalk.yellow('Cruncher Name'),
      chalk.yellow('Status')
    ]);

    let totalPayout = 0;
    const prizesToShow = Math.min(preparedPrizes.length, MAX_PRIZES_BATCH_SIZE);

    for (let i = 0; i < prizesToShow; i++) {
      const prize = preparedPrizes[i];
      totalPayout += prize.prize;

      previewTable.push([
        chalk.white((i + 1).toString()),
        chalk.green((prize.prize / 1000000).toFixed(6)), // Convert from microUSDC
        chalk.white(prize.cruncherIndex.toString()),
        chalk.cyan(prize.cruncherName.length > 16 ? prize.cruncherName.slice(0, 16) + '..' : prize.cruncherName),
        chalk.green('✓ Ready')
      ]);
    }

    if (preparedPrizes.length > MAX_PRIZES_BATCH_SIZE) {
      const remainingPayout = preparedPrizes.slice(MAX_PRIZES_BATCH_SIZE)
        .reduce((sum, p) => sum + p.prize, 0);
      previewTable.push([
        chalk.gray('...'),
        chalk.gray(`+${(remainingPayout / 1000000).toFixed(6)}`),
        '',
        chalk.gray(`+${preparedPrizes.length - MAX_PRIZES_BATCH_SIZE} more`),
        ''
      ]);
      totalPayout = preparedPrizes.reduce((sum, p) => sum + p.prize, 0);
    }

    console.log(previewTable.toString());

    // Enhanced Summary
    console.log(chalk.cyan.bold('\nPrepared Prizes Summary'));
    console.log(chalk.gray('─'.repeat(50)));
    const summaryTable = createTable({colWidths: [25, 30]});
    
    const uniqueCrunchers = new Set(preparedPrizes.map(p => p.cruncherAddress.toString())).size;
    const groupingReduction = originalPrizes.length - preparedPrizes.length;
    
    summaryTable.push(
      [chalk.yellow('Original Prizes'), chalk.white(originalPrizes.length.toString())],
      [chalk.yellow('Prepared Prizes'), chalk.white(preparedPrizes.length.toString())],
      [chalk.yellow('Unique Crunchers'), chalk.white(uniqueCrunchers.toString())],
      [chalk.yellow('Grouping Reduction'), groupingReduction > 0 ? chalk.green(`-${groupingReduction}`) : chalk.gray('0')],
      [chalk.yellow('Total Payout'), chalk.green(`${(totalPayout / 1000000).toFixed(6)} USDC`)],
      [chalk.yellow('Token Accounts'), chalk.green('✓ Created')]
    );
    console.log(summaryTable.toString());
    
    console.log(chalk.gray('═'.repeat(80)));
  }
  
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
          chalk.green(`${(prize.prize).toFixed(0)} USDC`), // Convert from micro USDC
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
        [chalk.yellow('Total Amount'), chalk.green(`${(totalAmount).toFixed(0)} USDC`)],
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
        // Optional: Get current checkpoint for validation if needed
        // const currentCheckpointAccountAndAddress =
        //   await crunchAccountService.getCurrentCheckpoint(crunchAddress);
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
      
      // Prepare prizes early - this allows inspection and reuse
      console.log(chalk.cyan('🔄 Preparing prizes...'));
      const preparedPrizes = await crunchService.checkpointPreparePrizes(crunchName, prizesToPayout);
      console.log(chalk.green(`✅ Prepared ${preparedPrizes.length} prizes`));

      // Show enhanced preview with prepared prize info
      if (!this.resolvedOptions.quiet && !dryrun) {
        await this.displayPreparedPrizesPreview(crunchName, preparedPrizes, prizesToPayout);
        
        const confirmed = await this.promptUserConfirmation(
          chalk.yellow(`\nDo you want to create this checkpoint with ${preparedPrizes.length} prepared prizes?`)
        );
        
        if (!confirmed) {
          console.log(chalk.gray('\nCheckpoint creation cancelled by user.'));
          return;
        }
      }

      // Execute checkpoint creation with prepared prizes
      // Create enhanced batch memo with prize breakdown sorted by largest prizes
      const totalPayout = preparedPrizes.reduce((sum, prize) => sum + prize.prize, 0) / 1_000_000; // Convert from microUSDC to USDC
      
      // Sort prizes by amount (largest first) for the summary
      const sortedPrizes = [...preparedPrizes].sort((a, b) => b.prize - a.prize);
      const top10Prizes = sortedPrizes.slice(0, 10);
      
      // Create formatted prize list for top winners
      const topPrizesList = top10Prizes.map((prize, index) => 
        `${index + 1}. ${prize.cruncherName}: ${(prize.prize / 1_000_000).toFixed(6)} USDC`
      ).join('\n');
      
      const remainingPrizes = preparedPrizes.length > 10 ? `\n... and ${preparedPrizes.length - 10} more prizes` : '';
      
      // Enhanced batch memo with summary
      const batchSummary = this.isMultisigMode() 
        ? `BATCH PAYOUT SUMMARY for "${crunchName}"\n` +
          `═══════════════════════════════════════\n` +
          `Total Prizes: ${preparedPrizes.length}\n` +
          `Total Amount: ${totalPayout.toFixed(6)} USDC\n` +
          `Unique Recipients: ${new Set(preparedPrizes.map(p => p.cruncherAddress.toString())).size}\n\n` +
          `TOP 10 PRIZES (sorted by amount):\n` +
          `${topPrizesList}${remainingPrizes}\n\n` +
          `This batch groups createCheckpoint and addPrizes operations into a single multisig proposal.`
        : `Create checkpoint for "${crunchName}" with ${preparedPrizes.length} prizes (${totalPayout.toFixed(6)} USDC total):\n${topPrizesList}${remainingPrizes}`;
      
      const detailedMemo = batchSummary;
      
      // Use batch functionality for multisig operations to group createCheckpoint and addPrizes instructions
      const output = this.isMultisigMode() 
        ? await this.executeOrProposeBatchInstructions(async () => {
            // Get all instructions and split each into its own transaction for batching
            const instructions = await crunchService.checkpointCreate(crunchName, preparedPrizes, this.getSigner());
            return instructions.map(ix => [ix]); // Convert each instruction to its own transaction
          }, detailedMemo)
        : await this.executeOrProposeInstructions(async () => {
            return await crunchService.checkpointCreate(crunchName, preparedPrizes, this.getSigner());
          }, detailedMemo);

      if(this.resolvedOptions.output === 'json') {
        // This is still a work in progress
        this.output(output);
        this.success("Checkpoint created successfully", {
          crunchName,
          prizeFileName,
          prizesProcessed: prizesToPayout.length,
          totalPrizes: prizes.length,
          checkpointOutput: output
        });
      } else {
        this.displayActionComplete("Checkpoint created successfully", this.isMultisigMode());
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