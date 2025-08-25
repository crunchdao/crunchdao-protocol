import * as anchor from "@coral-xyz/anchor";
import { ConfigManager } from "../config";
import { createAnchorProvider } from "../providers";
import { setLevel } from "../../../lib/utils/logging";
import log from "../../../lib/utils/logging";
import { Coordinator } from "../../../target/types/coordinator";
import CoordinatorIDL from "../../../target/idl/coordinator.json";
import { Keypair, PublicKey, TransactionInstruction } from "@solana/web3.js";
import * as fs from "fs";
import { createMultisigService, MultisigService } from "../../../lib/services/multisig.service";
import { getNetworkFromUrl } from "../utils/rpc-resolver";
import chalk from "chalk";
import Table from "cli-table3";
import { formatAddressWithLink, formatTransactionWithLink } from "../utils/address-utils";


export abstract class BaseCommand {
  protected config: ConfigManager;
  protected provider: anchor.AnchorProvider;
  protected program: anchor.Program<Coordinator>;
  protected resolvedOptions: { network: string; wallet: string; loglevel: string; output: string | null, quiet: boolean };

  protected cruncherFeePayerKeypair: Keypair;
  protected cruncherFeePayerPublicKey: PublicKey;
  protected multisigService: MultisigService | null = null;
  protected network: string;

  constructor(options: { url?: string; wallet?: string; loglevel?: string; output?: string; multisig?: string; quiet?: boolean }) {
    const configManager = new ConfigManager();
    const globalConfig = configManager.load();
    
    // Prioritize command line options > config values > defaults
    const networkOrUrl = options.url || globalConfig.url || 'mainnet-beta';
    const wallet = options.wallet || globalConfig.wallet;
    const loglevel = options.loglevel || globalConfig.loglevel;
    const output = options.output || globalConfig.output || null;
    const multisigAddress = options.multisig || globalConfig.multisigAddress;
    const quiet = options.quiet || false;
    
    // Create a config object that includes the resolved format option
    setLevel(loglevel as any);
    
    // Determine the actual network name for explorer links and other features
    this.network = getNetworkFromUrl(networkOrUrl);
    
    // Store resolved options for use in error handlers
    this.resolvedOptions = { network: networkOrUrl, wallet, loglevel, output, quiet };
    
    this.provider = createAnchorProvider(networkOrUrl, wallet);
    anchor.setProvider(this.provider);
    
    // Log RPC endpoint for transparency
    //log.info(`🔗 RPC Endpoint: ${this.provider.connection.rpcEndpoint}`);
    
    // Create program using imported IDL (will be inlined by tsup)
    this.program = new anchor.Program<Coordinator>(CoordinatorIDL, this.provider);
    
    // Initialize multisig service if multisig address is provided
    if (multisigAddress) {
      try {
        this.multisigService = createMultisigService(
          this.provider.connection,
          multisigAddress,
          this.provider.wallet
        );
      } catch (error) {
        console.log(chalk.red(`⚠️  Failed to initialize multisig service: ${error}`));
      }
    }
  }

  /**
   * Handle errors by logging them and exiting with the specified exit code
   * @param error The error to handle
   * @param exitCode The exit code to use (default: 1)
   */
  protected handleError(error: any, exitCode: number = 1): never {
    log.error("Error:", error);
    process.exit(exitCode);
  }

  protected output(data: any) {
    console.log(JSON.stringify(data, null, 2));
  }

  /**
   * Display a highlighted action banner to make the operation clear
   * @param action The action being performed (e.g., "Updating claim expiry", "Approving coordinator")
   * @param details Additional details about the action (e.g., "to 30 days", "GPXg...xyz")
   */
  protected displayAction(action: string, details?: string): void {

    const separator = "═".repeat(60);
    
    console.log(`\n${chalk.blue(separator)}`);
    
    if (details) {
      console.log(`${chalk.yellow.bold(action)} ${chalk.white(details)}`);
    } else {
      console.log(`${chalk.yellow.bold(action)}`);
    }
    
    console.log(`${chalk.blue(separator)}\n`);
  }

  /**
   * Display action completion with success/proposal status
   * @param action The completed action
   * @param isMultisig Whether this was a multisig proposal
   */
  protected displayActionComplete(action: string, isMultisig: boolean = false): void {
    if (isMultisig) {
      console.log(`\n${chalk.green.bold("✅")} ${chalk.white(action)} ${chalk.cyan("proposal created")}`);
    } else {
      console.log(`\n${chalk.green.bold("✅")} ${chalk.white(action)} ${chalk.green("completed successfully")}`);
    }
  }

  /**
   * Execute instructions either directly or propose to multisig
   */
  protected async executeOrProposeInstructions(
    instructionFunction: () => Promise<TransactionInstruction[]>,
    memo: string = "Transaction via CLI",
    options?: {
      executeInSeparateTransaction?: boolean
    }
  ): Promise<void> {
    if (this.multisigService) {
      // Multisig mode - propose instructions to multisig
      await this.proposeInstructionsToMultisig(instructionFunction, memo);
    } else {
      // Direct execution mode - convert to transaction and execute
      const executeInSeparateTransaction = options.executeInSeparateTransaction ?? false;
      const instructions = await instructionFunction();
      const signature: string = "";
      if (executeInSeparateTransaction) {
        console.log("executing separately");
        const tx1 = new anchor.web3.Transaction().add(instructions[0]);
        await this.provider.sendAndConfirm(tx1);
        const tx2 = new anchor.web3.Transaction().add(instructions[1]);
        const signature = await this.provider.sendAndConfirm(tx2);
      }
      else {
        const tx = new anchor.web3.Transaction().add(...instructions);
        const signature = await this.provider.sendAndConfirm(tx);
      }
      
      // Display transaction with clickable link to Solana Explorer
      const formattedTx = formatTransactionWithLink(signature, this.network);
      console.log(`${chalk.green.bold('✅ Transaction executed:')} ${formattedTx}`);
    }
  }

  /**
   * Execute instruction sets as batch either directly or propose to multisig
   */
  protected async executeOrProposeBatchInstructions(
    instructionSetsFunction: () => Promise<TransactionInstruction[][]>,
    memo: string = "Batch transaction via CLI"
  ): Promise<void> {
    if (this.multisigService) {
      // Multisig mode - propose batch to multisig
      await this.proposeBatchToMultisig(instructionSetsFunction, memo);
    } else {
      // Direct execution mode - convert to transactions and execute
      const instructionSets = await instructionSetsFunction();
      
      // Execute each set as a separate transaction
      const signatures: string[] = [];
      for (const instructions of instructionSets) {
        console.log(`\n${chalk.magenta("Creating transaction for")} ${chalk.white.bold(instructions.length)} ${chalk.magenta("instruction(s)...")}`);
        const tx = new anchor.web3.Transaction().add(...instructions);
        const signature = await this.provider.sendAndConfirm(tx);
        console.log(`executed ${signature}`);
        signatures.push(signature);
      }
      
      // Display all transactions with clickable links to Solana Explorer
      console.log(`${chalk.green.bold('✅ Transactions executed:')}`);
      signatures.forEach((sig, index) => {
        const formattedTx = formatTransactionWithLink(sig, this.network);
        console.log(`  ${index + 1}. ${formattedTx}`);
      });
    }
  }

  /**
   * Propose batch to the multisig
   */
  private async proposeBatchToMultisig(
    instructionSetsFunction: () => Promise<TransactionInstruction[][]>,
    memo: string
  ): Promise<void> {
    try {
      console.log(`${chalk.yellow.bold("Preparing multisig batch proposal")}`);
      
      // Get multisig info first
      const multisigInfo = await this.multisigService!.getMultisigInfo();
      
      // Create multisig details table
      console.log(`\n${chalk.blue.bold('Multisig Details')}`);
      const detailsTable = new Table({
        chars: { 'top': '', 'top-mid': '', 'top-left': '', 'top-right': '', 'bottom': '', 'bottom-mid': '', 'bottom-left': '', 'bottom-right': '', 'left': '', 'left-mid': '', 'mid': '', 'mid-mid': '', 'right': '', 'right-mid': '', 'middle': ' ' },
        style: { 'padding-left': 2, 'padding-right': 0, border: [], head: [] }
      });
      
      detailsTable.push(
        [chalk.yellow('Address:'), formatAddressWithLink(multisigInfo.address, this.network)],
        [chalk.yellow('Vault:'), formatAddressWithLink(this.multisigService!.getVaultPDA().toBase58(), this.network)],
        [chalk.yellow('Proposer:'), formatAddressWithLink(this.provider.wallet.publicKey.toBase58(), this.network)],
        [chalk.yellow('Threshold:'), chalk.white(`${multisigInfo.threshold}/${multisigInfo.members} signatures required`)],
        [chalk.yellow('Next Batch:'), chalk.white(`#${multisigInfo.transactionIndex + 1}`)]
      );
      
      console.log(detailsTable.toString());
      
      // Get the instruction sets
      const instructionSets = await instructionSetsFunction();
      
      console.log(`\n${chalk.magenta("Creating batch with")} ${chalk.white.bold(instructionSets.length)} ${chalk.magenta("transaction(s)...")}`);
      
      // Actually propose the batch to the multisig
      const batchResult = await this.multisigService!.proposeBatch(instructionSets, memo);
      
      // Success message with batch details
      console.log(`\n${chalk.green.bold('✅ Batch proposal created successfully!')}`);
      
      // Create batch results table
      const batchTable = new Table({
        chars: { 'top': '═', 'top-mid': '╦', 'top-left': '╔', 'top-right': '╗', 'bottom': '═', 'bottom-mid': '╩', 'bottom-left': '╚', 'bottom-right': '╝', 'left': '║', 'left-mid': '╠', 'mid': '═', 'mid-mid': '╬', 'right': '║', 'right-mid': '╣', 'middle': '║' },
        style: { 'padding-left': 1, 'padding-right': 1, border: ['blue'], head: [] }
      });
      
      batchTable.push(
        [chalk.cyan.bold('Batch ID'), chalk.white.bold(`#${batchResult.batchIndex}`)],
        [chalk.cyan.bold('Transactions'), chalk.white.bold(`${batchResult.transactionsAdded}`)],
        [chalk.cyan.bold('Review URL'), chalk.blue.underline(batchResult.proposalUrl)],
        [chalk.yellow('Description:'), chalk.cyan(memo)],
        [chalk.cyan.bold('Status'), chalk.yellow('Awaiting Approvals')],
        [chalk.cyan.bold('Required'), chalk.white(`${multisigInfo.threshold} of ${multisigInfo.members} signatures`)]
      );
      
      console.log(`\n${batchTable.toString()}`);
      
      console.log(`\n${chalk.blue('💡 Next:')} ${chalk.white('Ask other multisig members to approve this batch proposal')}`);
      console.log(`${chalk.yellow('⚠️  Note:')} ${chalk.gray('All transactions execute atomically after')} ${chalk.white.bold(multisigInfo.threshold)} ${chalk.gray('approvals')}`);
      
    } catch (error) {
      throw new Error(`Failed to propose batch to multisig: ${error}`);
    }
  }

  /**
   * Propose instructions to the multisig
   */
  private async proposeInstructionsToMultisig(
    instructionFunction: () => Promise<TransactionInstruction[]>,
    memo: string
  ): Promise<void> {
    try {
      console.log(`${chalk.yellow.bold("Preparing multisig proposal")}`);
      
      // Get multisig info first
      const multisigInfo = await this.multisigService!.getMultisigInfo();
      
      // Create multisig details table
      console.log(`\n${chalk.blue.bold('Multisig Details')}`);
      const detailsTable = new Table({
        chars: { 'top': '', 'top-mid': '', 'top-left': '', 'top-right': '', 'bottom': '', 'bottom-mid': '', 'bottom-left': '', 'bottom-right': '', 'left': '', 'left-mid': '', 'mid': '', 'mid-mid': '', 'right': '', 'right-mid': '', 'middle': ' ' },
        style: { 'padding-left': 2, 'padding-right': 0, border: [], head: [] }
      });
      
      detailsTable.push(
        [chalk.yellow('Address:'), formatAddressWithLink(multisigInfo.address, this.network)],
        [chalk.yellow('Vault:'), formatAddressWithLink(this.multisigService!.getVaultPDA().toBase58(), this.network)],
        [chalk.yellow('Proposer:'), formatAddressWithLink(this.provider.wallet.publicKey.toBase58(), this.network)],
        [chalk.yellow('Threshold:'), chalk.white(`${multisigInfo.threshold}/${multisigInfo.members} signatures required`)],
        [chalk.yellow('Next Transaction:'), chalk.white(`#${multisigInfo.transactionIndex + 1}`)]
      );
      
      console.log(detailsTable.toString());
      
      // Get the transaction instructions
      const instructions = await instructionFunction();
      
      console.log(`\n${chalk.magenta("Proposing")} ${chalk.white.bold(instructions.length)} ${chalk.magenta("instruction(s)...")}`);
      
      // Actually propose the transaction to the multisig
      const proposalResult = await this.multisigService!.proposeTransaction(instructions, memo);
      
      // Success message with proposal details
      console.log(`\n${chalk.green.bold('✅ Proposal created successfully!')}`);
      
      // Create proposal results table
      const proposalTable = new Table({
        chars: { 'top': '═', 'top-mid': '╦', 'top-left': '╔', 'top-right': '╗', 'bottom': '═', 'bottom-mid': '╩', 'bottom-left': '╚', 'bottom-right': '╝', 'left': '║', 'left-mid': '╠', 'mid': '═', 'mid-mid': '╬', 'right': '║', 'right-mid': '╣', 'middle': '║' },
        style: { 'padding-left': 1, 'padding-right': 1, border: ['blue'], head: [] }
      });
      
      proposalTable.push(
        [chalk.cyan.bold('Proposal ID'), chalk.white.bold(`#${proposalResult.transactionIndex}`)],
        [chalk.cyan.bold('Review URL'), chalk.blue.underline(proposalResult.proposalUrl)],
        [chalk.yellow('Description:'), chalk.cyan(memo)],
        [chalk.cyan.bold('Status'), chalk.yellow('Awaiting Approvals')],
        [chalk.cyan.bold('Required'), chalk.white(`${multisigInfo.threshold} of ${multisigInfo.members} signatures`)]
      );
      
      console.log(`\n${proposalTable.toString()}`);
      
      console.log(`\n${chalk.blue('💡 Next:')} ${chalk.white('Ask other multisig members to approve this proposal')}`);
      console.log(`${chalk.yellow('⚠️  Note:')} ${chalk.gray('Transaction executes automatically after')} ${chalk.white.bold(multisigInfo.threshold)} ${chalk.gray('approvals')}`);
      
    } catch (error) {
      throw new Error(`Failed to propose to multisig: ${error}`);
    }
  }

  /**
   * Check if multisig mode is enabled
   */
  protected isMultisigMode(): boolean {
    return this.multisigService !== null;
  }

  public getSigner(): PublicKey {
    return this.isMultisigMode() ? this.multisigService!.getVaultPDA() : this.provider.wallet.publicKey;
  }
}