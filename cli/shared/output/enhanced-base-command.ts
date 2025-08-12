import { BaseCommand } from '../commands/base-command';
import { OutputHandler } from './handler';
import { OutputOptions } from './types';

export abstract class EnhancedBaseCommand extends BaseCommand {
  protected outputHandler: OutputHandler;

  constructor(options: any) {
    super(options);
    
    const outputOptions: OutputOptions = {
      format: options.format || 'json',
      quiet: options.quiet || false,
      verbose: options.verbose || false,
      exitOnError: true
    };
    
    this.outputHandler = new OutputHandler(outputOptions);
  }

  protected output<T>(data: T, command?: string): void {
    this.outputHandler.output(data, command);
  }

  protected handleError(error: any): never {
    return this.outputHandler.error(error);
  }

  protected success(message: string, data?: any): void {
    this.outputHandler.success(message, data);
  }

  protected warn(message: string, data?: any): void {
    this.outputHandler.warn(message, data);
  }

  /**
   * Generic transaction error handler for all commands
   * Handles common Solana transaction errors with user-friendly messages
   */
  protected handleTransactionError(error: any): never {
    // Check for coordinator not approved error (AnchorError) - multiple detection methods
    const isCoordinatorNotApproved = 
      (error.name === 'AnchorError' && 
       error.error && 
       error.error.errorCode && 
       error.error.errorCode.code === 'OnlyApprovedCoordinatorsAllowed') ||
      (error.message && error.message.includes('OnlyApprovedCoordinatorsAllowed')) ||
      (error.errorLogs && error.errorLogs.some((log: string) => log.includes('OnlyApprovedCoordinatorsAllowed')));

    if (isCoordinatorNotApproved) {
      const coordinatorAddress = this.provider.wallet.publicKey.toBase58();
      
      const customError = new Error(`Coordinator ${coordinatorAddress} is not approved yet. Contact admin to approve your coordinator.`);
      customError.name = 'CoordinatorNotApprovedError';
      (customError as any).code = 'COORDINATOR_NOT_APPROVED';
      (customError as any).details = {
        coordinatorAddress,
        errorCode: error.error?.errorCode?.code || 'OnlyApprovedCoordinatorsAllowed',
        errorNumber: error.error?.errorCode?.number || 6002,
        originalError: error.message || String(error)
      };
      (customError as any).originalError = error.message || String(error);
      (customError as any).originalStack = error.stack;
      
      return this.handleError(customError);
    }

    // Check for crunch not found error (Account does not exist)
    if (error.message && error.message.includes('Account does not exist or has no data')) {
      // Extract the crunch address from the error message
      const addressMatch = error.message.match(/[A-Za-z0-9]{32,44}/);
      const crunchAddress = addressMatch ? addressMatch[0] : 'unknown';
      
      const customError = new Error(`Crunch not found at address ${crunchAddress}. The crunch may not have been created yet.`);
      customError.name = 'CrunchNotFoundError';
      (customError as any).code = 'CRUNCH_NOT_FOUND';
      (customError as any).details = {
        crunchAddress,
        suggestion: 'Create the crunch first using: crunch create <name> <payoutAmount> <maxModelsPerCruncher>',
        originalError: error.message || String(error)
      };
      (customError as any).originalError = error.message || String(error);
      (customError as any).originalStack = error.stack;
      
      return this.handleError(customError);
    }


    // Check for SendTransactionError with insufficient funds (SOL)
    if (error.name === 'SendTransactionError' || 
        (error.transactionMessage && error.transactionMessage.includes('Attempt to debit an account but found no record of a prior credit'))) {
      
      const walletAddress = this.provider.wallet.publicKey.toBase58();
      const network = this.config.load().network || 'localnet';
      
      let creditInstructions = '';
      if (network === 'localnet' || network === 'devnet') {
        creditInstructions = `Run: solana airdrop 2 ${walletAddress}`;
      } else if (network === 'mainnet') {
        creditInstructions = 'Transfer SOL to your wallet address';
      }
      
      const customError = new Error(`No credit on ${walletAddress}. ${creditInstructions}`);
      customError.name = 'InsufficientFundsError';
      (customError as any).code = 'INSUFFICIENT_FUNDS';
      (customError as any).details = {
        walletAddress,
        network,
        creditInstructions,
        originalError: error.message || String(error)
      };
      (customError as any).originalError = error.message || String(error);
      (customError as any).originalStack = error.stack;
      
      return this.handleError(customError);
    }
    
    // Handle other transaction errors - you can add more specific handlers here
    return this.handleError(error);
  }
}