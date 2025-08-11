import { registerCoordinator } from "../../../../../lib/services/coordinator.service";
import { EnhancedBaseCommand } from "../../../../shared/output";

export class RegisterCommand extends EnhancedBaseCommand {
  async execute(name: string): Promise<void> {
    try {
      const tx = await registerCoordinator(this.program, name);
      this.success("Coordinator registered successfully", {
        transaction: tx,
        coordinatorName: name,
        coordinatorAddress: this.provider.wallet.publicKey.toBase58()
      });
    } catch (error) {
      this.handleRegisterError(error);
    }
  }

  private handleRegisterError(error: any): never {
    // Check for coordinator already registered error
    if (error.transactionLogs && 
        error.transactionLogs.some((log: string) => 
          log.includes('already in use') && log.includes('Allocate: account Address'))) {
      
      const coordinatorAddress = this.provider.wallet.publicKey.toBase58();
      
      const customError = new Error(`Coordinator already registered for address ${coordinatorAddress}`);
      customError.name = 'CoordinatorAlreadyRegisteredError';
      (customError as any).code = 'COORDINATOR_ALREADY_REGISTERED';
      (customError as any).details = {
        coordinatorAddress,
        coordinatorName: process.argv[process.argv.length - 1], // Get the name from command args
        originalError: error.message || String(error)
      };
      
      return this.handleError(customError);
    }
    
    // Fall back to generic transaction error handling
    return this.handleTransactionError(error);
  }
}