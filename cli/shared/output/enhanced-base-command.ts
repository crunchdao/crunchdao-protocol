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
    // Check for SendTransactionError with insufficient funds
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
      
      return this.handleError(customError);
    }
    
    // Handle other transaction errors - you can add more specific handlers here
    return this.handleError(error);
  }
}