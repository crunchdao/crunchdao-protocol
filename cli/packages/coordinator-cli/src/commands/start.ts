import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { EnhancedBaseCommand } from "../../../../shared/output";

export class StartCommand extends EnhancedBaseCommand {
  async execute(crunchName: string): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.program,
    });

    try {
      const tx = await crunchService.startCrunch(crunchName);
      this.success("Crunch started successfully", {
        transaction: tx,
        crunchName: crunchName
      });
    } catch (error) {
      this.handleStartError(error, crunchName);
    }
  }

  private handleStartError(error: any, crunchName: string): never {
    // Check for invalid crunch state to start error - multiple detection methods
    const isInvalidCrunchState = 
      (error.name === 'AnchorError' && 
       error.error && 
       error.error.errorCode && 
       error.error.errorCode.code === 'InvalidCrunchStateToStart') ||
      (error.message && error.message.includes('InvalidCrunchStateToStart')) ||
      (error.message && error.message.includes('Crunch is not in the created state'));

    if (isInvalidCrunchState) {
      const customError = new Error(`Cannot start crunch "${crunchName}". The crunch is not in the created state (it may already be started, ended, or in another state).`);
      customError.name = 'InvalidCrunchStateError';
      (customError as any).code = 'INVALID_CRUNCH_STATE_TO_START';
      (customError as any).details = {
        crunchName,
        errorCode: error.error?.errorCode?.code || 'InvalidCrunchStateToStart',
        errorNumber: error.error?.errorCode?.number || 6008,
        suggestion: 'Check the crunch status using: crunch get <name>',
        originalError: error.message || String(error)
      };
      
      return this.handleError(customError);
    }
    
    // Fall back to generic transaction error handling
    return this.handleTransactionError(error, crunchName);
  }
}