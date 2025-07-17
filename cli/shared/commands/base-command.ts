import * as anchor from "@coral-xyz/anchor";
import { ConfigManager } from "../config";
import { createAnchorProvider } from "../providers";
import { setLevel } from "../../../lib/utils/logging";
import log from "../../../lib/utils/logging";
import { Coordinator } from "../../../target/types/coordinator";
import CoordinatorIDL from "../../../target/idl/coordinator.json";
import { Keypair, PublicKey } from "@solana/web3.js";
import * as fs from "fs";

export abstract class BaseCommand {
  protected config: ConfigManager;
  protected provider: anchor.AnchorProvider;
  protected program: anchor.Program<Coordinator>;
  protected cruncherFeePayerKeypair: Keypair;
  protected cruncherFeePayerPublicKey: PublicKey;

  constructor(options: { network?: string; wallet?: string; loglevel?: string; cruncherFeePayer?: string }) {
    this.config = new ConfigManager();
    const globalConfig = this.config.load();
    
    const network = options.network || globalConfig.network;
    const wallet = options.wallet || globalConfig.wallet;
    const loglevel = options.loglevel || globalConfig.loglevel;
    const cruncherFeePayer = options.cruncherFeePayer || globalConfig.cruncherFeePayer;
    
    setLevel(loglevel as any);
    
    // Load cruncher fee payer keypair
    this.cruncherFeePayerKeypair = this.loadKeypair(cruncherFeePayer);
    this.cruncherFeePayerPublicKey = this.cruncherFeePayerKeypair.publicKey;
    
    this.provider = createAnchorProvider(network, wallet);
    anchor.setProvider(this.provider);
    
    // Create program using imported IDL (will be inlined by tsup)
    this.program = new anchor.Program<Coordinator>(CoordinatorIDL, this.provider);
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
}