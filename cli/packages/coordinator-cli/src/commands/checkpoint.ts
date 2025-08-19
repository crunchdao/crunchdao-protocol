import * as fs from "fs";
import { CrunchServiceWithContext, ModelNotFoundError, NoModelsRegisteredError } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { readPrizeJsonFile } from "../../../../shared/utils";
import { EnhancedBaseCommand } from "../../../../shared/output";

const MAX_PRIZES_BATCH_SIZE = 15;

export class CheckpointCommand extends EnhancedBaseCommand {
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
        const checkpoint = currentCheckpointAccountAndAddress?.account;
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

      let prizes;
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
      const transformedCheckpoint = {
        address: checkpoint.address.toBase58(),
        account: {
          status: checkpoint.account.status,
          crunch: checkpoint.account.crunch.toBase58(),
          coordinator: checkpoint.account.coordinator.toBase58(),
          index: checkpoint.account.index,
          timestamp: Number(checkpoint.account.timestamp), // Convert BigNum to number
          timestampDate: new Date(Number(checkpoint.account.timestamp) * 1000).toISOString(), // Human readable date
          prizes: checkpoint.account.prizes.map(prize => ({
            prize: Number(prize.prize), // Convert BigNum to number
            cruncherIndex: prize.cruncherIndex,
            claimed: prize.claimed
          }))
          // Intentionally omitting bump field as requested
        }
      };
      if(this.resolvedOptions.output === 'json') {
        this.output(transformedCheckpoint);
      } else {
        this.success("Current checkpoint retrieved", transformedCheckpoint);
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