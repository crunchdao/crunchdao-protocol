import * as anchor from "@coral-xyz/anchor";
import { ConfigManager } from "../config";
import { createAnchorProvider } from "../providers";
import { setLevel } from "../../../lib/utils/logging";
import log from "../../../lib/utils/logging";
import { Coordinator } from "../../../target/types/coordinator";
import CoordinatorIDL from "../../../target/idl/coordinator.json";
import { Keypair, PublicKey } from "@solana/web3.js";
import * as fs from "fs";
import { resolveMultisigAddress } from "../utils/network-resolver";
import { createMultisigService, MultisigService } from "../../../lib/services/multisig.service";

export abstract class BaseCommand {
  protected config: ConfigManager;
  protected provider: anchor.AnchorProvider;
  protected program: anchor.Program<Coordinator>;
  protected cruncherFeePayerKeypair: Keypair;
  protected cruncherFeePayerPublicKey: PublicKey;
  protected multisigService: MultisigService | null = null;
  protected network: string;

  constructor(options: { network?: string; wallet?: string; loglevel?: string; cruncherFeePayer?: string; multisig?: string }) {
    this.config = new ConfigManager();
    const globalConfig = this.config.load();
    
    const network = options.network || globalConfig.network;
    const wallet = options.wallet || globalConfig.wallet;
    const loglevel = options.loglevel || globalConfig.loglevel;
    const cruncherFeePayer = options.cruncherFeePayer || globalConfig.cruncherFeePayer;
    const multisigAddress = options.multisig || globalConfig.multisigAddress || resolveMultisigAddress(network);
    
    this.network = network;
    setLevel(loglevel as any);
    
    // Load cruncher fee payer keypair
    this.cruncherFeePayerKeypair = this.loadKeypair(cruncherFeePayer);
    this.cruncherFeePayerPublicKey = this.cruncherFeePayerKeypair.publicKey;
    
    this.provider = createAnchorProvider(network, wallet);
    anchor.setProvider(this.provider);
    
    // Create program using imported IDL (will be inlined by tsup)
    this.program = new anchor.Program<Coordinator>(CoordinatorIDL, this.provider);
    
    // Initialize multisig service if multisig address is provided
    if (multisigAddress) {
      try {
        this.multisigService = createMultisigService(
          this.provider.connection,
          multisigAddress,
          this.provider.wallet.publicKey,
          this.provider.wallet
        );
        log.info(`🔒 Multisig mode enabled: ${multisigAddress}, Wallet: ${this.provider.wallet.publicKey.toBase58()}`);
      } catch (error) {
        log.warn(`⚠️  Failed to initialize multisig service: ${error}`);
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
   * Load keypair from file path
   * @param keypairPath Path to the keypair file
   * @returns Keypair object
   */
  private loadKeypair(keypairPath: string): Keypair {
    try {
      const keypairData = fs.readFileSync(keypairPath, 'utf-8');
      const secretKey = new Uint8Array(JSON.parse(keypairData));
      return Keypair.fromSecretKey(secretKey);
    } catch (error) {
      throw new Error(`Failed to load keypair from ${keypairPath}: ${error}`);
    }
  }

  /**
   * Create signRemotePayer function using the configured keypair
   * @returns signRemotePayer function
   */
  protected createSignRemotePayer() {
    return async (transaction: Buffer) => {
      const { Transaction } = await import("@solana/web3.js");
      
      // Decode and deserialize transaction
      const tx = Transaction.from(transaction);
      
      // Overwrite fee payer with the backend's keypair
      tx.feePayer = this.cruncherFeePayerKeypair.publicKey;
      tx.partialSign(this.cruncherFeePayerKeypair);

      // Serialize the signed transaction
      const signedTx = tx.serialize({
        requireAllSignatures: false,
        verifySignatures: false,
      });
      return { signedTransaction: Buffer.from(signedTx).toString("base64") };
    };
  }

  /**
   * Execute instructions either directly or propose to multisig
   */
  protected async executeOrProposeInstructions(
    instructionFunction: () => Promise<any[]>
  ): Promise<void> {
    if (this.multisigService) {
      // Multisig mode - propose instructions to multisig
      await this.proposeInstructionsToMultisig(instructionFunction);
    } else {
      // Direct execution mode - convert to transaction and execute
      const instructions = await instructionFunction();
      
      // Log instruction details
      this.logInstructionDetails(instructions);
      
      const tx = new anchor.web3.Transaction().add(...instructions);
      const signature = await this.provider.sendAndConfirm(tx);
      log.info(`✅ Transaction executed: ${signature}`);
    }
  }

  /**
   * Log concise instruction details focusing on signers and accounts
   * @param instructions Array of TransactionInstruction objects
   */
  private logInstructionDetails(instructions: anchor.web3.TransactionInstruction[]): void {
    log.info(`\n📋 Transaction Instructions (${instructions.length}):`);
    
    instructions.forEach((instruction, index) => {
      log.info(`\n📝 Instruction #${index + 1}:`);
      
      // Program ID
      log.info(`   Program: ${instruction.programId.toBase58()}`);
      
      // Signers (accounts that must sign)
      const signers = instruction.keys.filter(key => key.isSigner);
      if (signers.length > 0) {
        log.info(`   ✍️  Signers (${signers.length}):`);
        signers.forEach((signer, i) => {
          const writable = signer.isWritable ? "Writable" : "Read-only";
          log.info(`      ${i + 1}. ${signer.pubkey.toBase58()} (${writable})`);
        });
      }
      
      // Non-signer accounts
      const nonSigners = instruction.keys.filter(key => !key.isSigner);
      if (nonSigners.length > 0) {
        log.info(`   👁️  Accounts (${nonSigners.length}):`);
        nonSigners.forEach((account, i) => {
          const writable = account.isWritable ? "Writable" : "Read-only";
          log.info(`      ${i + 1}. ${account.pubkey.toBase58()} (${writable})`);
        });
      }
      
      // Data length
      if (instruction.data && instruction.data.length > 0) {
        log.info(`   📄 Data: ${instruction.data.length} bytes`);
      }
    });
  }

  /**
   * Propose a transaction to the multisig
   */
  private async proposeToMultisig(txFunction: () => Promise<string>): Promise<void> {
    try {
      log.info("🔄 Preparing transaction for multisig proposal...");
      
      // Get multisig info first
      const multisigInfo = await this.multisigService!.getMultisigInfo();
      
      log.info(`📋 Multisig Info:`);
      log.info(`   Address: ${multisigInfo.address}`);
      log.info(`   Threshold: ${multisigInfo.threshold}/${multisigInfo.members}`);
      log.info(`   Current TX Index: ${multisigInfo.transactionIndex}`);
      
      // For now, we'll simulate the proposal process
      // In a real implementation, we'd need to build the transaction instructions
      // and propose them to the multisig
      
      const nextIndex = Number(multisigInfo.transactionIndex) + 1;
      const proposalUrl = `https://v4.squads.so/dashboard/${multisigInfo.address}`;
      
      log.info(`\n🎯 Transaction prepared for multisig proposal:`);
      log.info(`📊 Proposal Index: ${nextIndex}`);
      log.info(`🔗 Review/Approve: ${proposalUrl}`);
      log.info(`⏳ Next: Ask other multisig members to approve proposal #${nextIndex}`);
      log.info(`\n💡 Note: This is a proposal - the transaction will execute only after threshold approval.`);
      
    } catch (error) {
      throw new Error(`Failed to propose to multisig: ${error}`);
    }
  }

  /**
   * Propose instructions to the multisig
   */
  private async proposeInstructionsToMultisig(
    instructionFunction: () => Promise<any[]>
  ): Promise<void> {
    try {
      log.info("🔄 Preparing instructions for multisig proposal...");
      
      // Get multisig info first
      const multisigInfo = await this.multisigService!.getMultisigInfo();
      
      log.info(`📋 Multisig Info:`);
      log.info(`   Address: ${multisigInfo.address}`);
      log.info(`   Threshold: ${multisigInfo.threshold}/${multisigInfo.members}`);
      log.info(`   Current TX Index: ${multisigInfo.transactionIndex}`);
      
      // Get the transaction instructions
      // For multisig execution, we need to use the multisig PDA as the signer
      const instructions = await instructionFunction();
      
      // Log instruction details
      this.logInstructionDetails(instructions);
      
      log.info(`📝 Proposing ${instructions.length} instruction(s) to multisig...`);
      
      // Actually propose the transaction to the multisig
      const proposalResult = await this.multisigService!.proposeTransaction(instructions);
      
      log.info(`\n✅ Transaction proposal created successfully!`);
      log.info(`📊 Proposal Index: ${proposalResult.transactionIndex}`);
      log.info(`🔗 Review/Approve: ${proposalResult.proposalUrl}`);
      log.info(`⏳ Next: Ask other multisig members to approve proposal #${proposalResult.transactionIndex}`);
      log.info(`\n💡 Note: This is a proposal - the transaction will execute only after threshold approval.`);
      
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
}