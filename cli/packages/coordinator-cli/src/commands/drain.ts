import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { CoordinatorServiceWithContext } from "../../../../../lib/services/coordinator.service";
import { getAccount } from "@solana/spl-token";
import { EnhancedBaseCommand } from "../../../../shared/output";

export class DrainCommand extends EnhancedBaseCommand {
  private getCrunchService() {
    return CrunchServiceWithContext({
      program: this.program,
    });
  }

  private getCrunchAccountService() {
    return CrunchAccountServiceWithContext({
      program: this.program,
    });
  }

  async execute(crunchName: string, network?: string, showSolscan?: boolean): Promise<void> {
    try {
      const crunchService = this.getCrunchService();
      const crunchAccountService = this.getCrunchAccountService();

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const crunch = await crunchAccountService.getCrunch(crunchAddress);

      const tokenAccount = await getAccount(this.provider.connection, crunch.rewardVault);
      const tx = await crunchService.drainUsdcFromCrunch(crunchName);

      const successData: any = {
        crunchName,
        transaction: tx,
        rewardVaultAddress: crunch.rewardVault.toBase58(),
        drainedAmount: tokenAccount.amount.toString()
      };
      
      if (showSolscan) {
        const solScanTxLink = (tx: string) => `https://solscan.io/tx/${tx}?cluster=${network}`;
        const solScanAddressLink = (address: string) => `https://solscan.io/address/${address}?cluster=${network}`;
        
        successData.solscanLinks = {
          transaction: solScanTxLink(tx),
          tokenAccount: solScanAddressLink(crunch.rewardVault.toBase58())
        };
      }

      this.success("USDC drained from crunch successfully", successData);
    } catch (error) {
      this.handleDrainError(error, crunchName);
    }
  }

  private handleDrainError(error: any, crunchName: string): never {
    // Check for checkpoint too young error
    const isCheckpointTooYoung = 
      (error.name === 'AnchorError' && 
       error.error && 
       error.error.errorCode && 
       error.error.errorCode.code === 'CheckpointTooYoung') ||
      (error.message && error.message.includes('CheckpointTooYoung')) ||
      (error.message && error.message.includes('Checkpoint too young'));

    if (isCheckpointTooYoung) {
      return this.handleCheckpointTooYoungError(error, crunchName);
    }

    // Check for crunch margin not paid out error
    const isMarginNotPaidOut = 
      (error.name === 'AnchorError' && 
       error.error && 
       error.error.errorCode && 
       error.error.errorCode.code === 'CrunchMarginNotPaidout') ||
      (error.message && error.message.includes('CrunchMarginNotPaidout')) ||
      (error.message && error.message.includes('Crunch margins are not paid out yet'));

    if (isMarginNotPaidOut) {
      const customError = new Error(`Cannot drain USDC from crunch "${crunchName}". The crunch margins must be paid out before draining remaining USDC.`);
      customError.name = 'CrunchMarginNotPaidOutError';
      (customError as any).code = 'CRUNCH_MARGIN_NOT_PAID_OUT';
      (customError as any).details = {
        crunchName,
        errorCode: error.error?.errorCode?.code || 'CrunchMarginNotPaidout',
        errorNumber: error.error?.errorCode?.number || 6010,
        originalError: error.message || String(error)
      };
      (customError as any).originalError = error.message || String(error);
      (customError as any).originalStack = error.stack;
      
      return this.handleError(customError);
    }
    
    // Fall back to generic transaction error handling
    return this.handleTransactionError(error, crunchName);
  }

  private async handleCheckpointTooYoungError(error: any, crunchName: string): Promise<never> {
    try {
      const coordinatorService = CoordinatorServiceWithContext({ program: this.program });
      const crunchAccountService = this.getCrunchAccountService();

      // Get coordinator account for claimExpirySeconds
      const coordinator = await coordinatorService.get();
      const claimExpirySeconds = Number(coordinator.claimExpirySeconds);

      // Get current checkpoint for timestamp
      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const currentCheckpoint = await crunchAccountService.getCurrentCheckpoint(crunchAddress);
      
      if (currentCheckpoint) {
        // Convert checkpoint timestamp (BN) to human readable date
        const checkpointTimestamp = Number(currentCheckpoint.account.timestampSlot);
        const expiryTimestamp = checkpointTimestamp + claimExpirySeconds;
        const expiryDate = new Date(expiryTimestamp * 1000); // Convert to milliseconds
        const currentDate = new Date();
        
        const timeUntilExpiry = expiryDate.getTime() - currentDate.getTime();
        const hoursUntilExpiry = Math.ceil(timeUntilExpiry / (1000 * 60 * 60));
        
        let waitMessage = '';
        if (timeUntilExpiry > 0) {
          if (hoursUntilExpiry > 24) {
            const daysUntilExpiry = Math.ceil(hoursUntilExpiry / 24);
            waitMessage = `Wait ${daysUntilExpiry} day${daysUntilExpiry > 1 ? 's' : ''}`;
          } else {
            waitMessage = `Wait ${hoursUntilExpiry} hour${hoursUntilExpiry > 1 ? 's' : ''}`;
          }
        } else {
          waitMessage = 'Should be available now (may need a few minutes)';
        }

        const customError = new Error(`Cannot drain USDC from crunch "${crunchName}" yet. The checkpoint is too young and must wait for the claim expiry period. ${waitMessage} until ${expiryDate.toLocaleString()}.`);
        customError.name = 'CheckpointTooYoungError';
        (customError as any).code = 'CHECKPOINT_TOO_YOUNG';
        (customError as any).details = {
          crunchName,
          checkpointTimestamp,
          claimExpirySeconds,
          expiryDate: expiryDate.toISOString(),
          currentDate: currentDate.toISOString(),
          hoursUntilExpiry: Math.max(0, hoursUntilExpiry),
          errorCode: error.error?.errorCode?.code || 'CheckpointTooYoung',
          errorNumber: error.error?.errorCode?.number || 6025,
          originalError: error.message || String(error)
        };
        (customError as any).originalError = error.message || String(error);
        (customError as any).originalStack = error.stack;
        
        return this.handleError(customError);
      } else {
        // Fallback if we can't get checkpoint info
        const customError = new Error(`Cannot drain USDC from crunch "${crunchName}" yet. The checkpoint is too young and must wait for the claim expiry period.`);
        customError.name = 'CheckpointTooYoungError';
        (customError as any).code = 'CHECKPOINT_TOO_YOUNG';
        (customError as any).details = {
          crunchName,
          claimExpirySeconds,
          errorCode: error.error?.errorCode?.code || 'CheckpointTooYoung',
          errorNumber: error.error?.errorCode?.number || 6025,
          originalError: error.message || String(error)
        };
        (customError as any).originalError = error.message || String(error);
        (customError as any).originalStack = error.stack;
        
        return this.handleError(customError);
      }
    } catch (fetchError) {
      // If we can't fetch the coordinator or checkpoint info, fall back to a simpler error
      const customError = new Error(`Cannot drain USDC from crunch "${crunchName}" yet. The checkpoint is too young and must wait for the claim expiry period.`);
      customError.name = 'CheckpointTooYoungError';
      (customError as any).code = 'CHECKPOINT_TOO_YOUNG';
      (customError as any).details = {
        crunchName,
        errorCode: error.error?.errorCode?.code || 'CheckpointTooYoung',
        errorNumber: error.error?.errorCode?.number || 6025,
        originalError: error.message || String(error),
        fetchError: fetchError.message || String(fetchError)
      };
      (customError as any).originalError = error.message || String(error);
      (customError as any).originalStack = error.stack;
      
      return this.handleError(customError);
    }
  }
}