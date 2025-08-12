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
        const customError = new Error("Prize file name is required");
        customError.name = 'PrizeFileRequiredError';
        (customError as any).code = 'PRIZE_FILE_REQUIRED';
        (customError as any).details = {
          crunchName,
          suggestion: 'Provide a valid prize file path as argument'
        };
        return this.handleError(customError);
      }

      if (!fs.existsSync(prizeFileName)) {
        const customError = new Error(`Prize file "${prizeFileName}" does not exist`);
        customError.name = 'PrizeFileNotFoundError';
        (customError as any).code = 'PRIZE_FILE_NOT_FOUND';
        (customError as any).details = {
          crunchName,
          prizeFileName,
          suggestion: 'Check the file path and ensure the prize file exists'
        };
        return this.handleError(customError);
      }

      let prizes;
      try {
        prizes = readPrizeJsonFile(prizeFileName);
      } catch (error) {
        if (error.message.includes('Invalid JSON') || error.message.includes('Invalid prize format')) {
          const customError = new Error(`Prize file validation failed: ${error.message}`);
          customError.name = 'InvalidPrizeFileError';
          (customError as any).code = 'INVALID_PRIZE_FILE_FORMAT';
          (customError as any).details = {
            prizeFileName,
            validationError: error.message,
            expectedFormat: 'Each line should contain: {"timestamp": number, "model": "string", "prize": number}. prizeId is optional.',
            suggestion: 'Check the prize file format and ensure all required fields are present with correct types'
          };
          return this.handleError(customError);
        }
        throw error; // Re-throw if it's a different type of error
      }
      
      const prizesToPayout = prizes.slice(0, MAX_PRIZES_BATCH_SIZE);
      console.log("Prizes to payout:", prizesToPayout);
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
        const customError = new Error(`No models registered for crunch "${crunchName}". At least one model must be registered before creating checkpoints.`);
        customError.name = 'NoModelsRegisteredForCrunchError';
        (customError as any).code = 'NO_MODELS_REGISTERED_FOR_CRUNCH';
        (customError as any).details = {
          crunchName,
          prizeFileName,
          suggestion: 'Register at least one model first using: crunch-cruncher model register <model_name>',
          originalError: error.message || String(error)
        };
        (customError as any).originalError = error.message || String(error);
        (customError as any).originalStack = error.stack;
        
        return this.handleError(customError);
      }
      
      // Check for ModelNotFoundError second
      if (error instanceof ModelNotFoundError) {
        const customError = new Error(`Model "${error.modelId}" does not exist in crunch "${crunchName}". The model must be registered first.`);
        customError.name = 'ModelNotFoundInPrizeFileError';
        (customError as any).code = 'MODEL_NOT_FOUND_IN_PRIZE_FILE';
        (customError as any).details = {
          crunchName,
          modelId: error.modelId,
          prizeFileName,
          suggestion: 'Remove the model from the prize file or register the model first using: crunch-cruncher model register <model_name>',
          originalError: error.message || String(error)
        };
        (customError as any).originalError = error.message || String(error);
        (customError as any).originalStack = error.stack;
        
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
      
      this.success("Current checkpoint retrieved", {
        crunchName,
        checkpoint
      });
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