import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { EnhancedBaseCommand } from "../../../../shared/output";

export class EndCommand extends EnhancedBaseCommand {
  private getCrunchService() {
    return CrunchServiceWithContext({
      program: this.program,
    });
  }

  async execute(crunchName: string): Promise<void> {
    try {
      const crunchService = this.getCrunchService();
      const tx = await crunchService.endCrunch(crunchName);
      
      this.success("Crunch ended successfully", {
        crunchName,
        transaction: tx
      });
    } catch (error) {
      this.handleEndError(error, crunchName);
    }
  }

  private handleEndError(error: any, crunchName: string): never {
    // Check for invalid crunch state to end error - similar to start command
    const isInvalidCrunchStateToEnd = 
      (error.name === 'AnchorError' && 
       error.error && 
       error.error.errorCode && 
       (error.error.errorCode.code === 'InvalidCrunchStateToEnd' || 
        error.error.errorCode.code === 'InvalidCrunchStateToStart')) ||
      (error.message && (error.message.includes('InvalidCrunchStateToEnd') || 
                        error.message.includes('InvalidCrunchStateToStart'))) ||
      (error.message && error.message.includes('Crunch is not in the started state'));

    if (isInvalidCrunchStateToEnd) {
      const customError = new Error(`Cannot end crunch "${crunchName}". The crunch is not in the started state (it may already be ended, not started yet, or in another state).`);
      customError.name = 'InvalidCrunchStateToEndError';
      (customError as any).code = 'INVALID_CRUNCH_STATE_TO_END';
      (customError as any).details = {
        crunchName,
        errorCode: error.error?.errorCode?.code || 'InvalidCrunchStateToEnd',
        errorNumber: error.error?.errorCode?.number,
        originalError: error.message || String(error)
      };
      (customError as any).originalError = error.message || String(error);
      (customError as any).originalStack = error.stack;
      
      return this.handleError(customError);
    }
    
    // Fall back to generic transaction error handling
    return this.handleTransactionError(error, crunchName);
  }
}