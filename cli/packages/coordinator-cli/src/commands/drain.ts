import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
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
}