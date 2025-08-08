import * as anchor from "@coral-xyz/anchor";
import { ConfigManager } from "../config";
import { createAnchorProvider } from "../providers";
import { setLevel } from "../../../lib/utils/logging";
import log from "../../../lib/utils/logging";
import { Coordinator } from "../../../target/types/coordinator";
import CoordinatorIDL from "../../../target/idl/coordinator.json";
import { PublicKey } from "@solana/web3.js";
import { createRemoteSigner } from "../../../lib/services/transaction.remote.sign";

export abstract class BaseCommand {
  protected config: ConfigManager;
  protected provider: anchor.AnchorProvider;
  protected program: anchor.Program<Coordinator>;
  protected backendServiceUrl: string;
  protected remoteSigner: (tx: Buffer) => Promise<{ signedTransaction: string }>;

  constructor(options: {
    network?: string;
    wallet?: string;
    loglevel?: string;
    backendServiceUrl?: string;
  }) {
    this.config = new ConfigManager();
    const globalConfig = this.config.load();

    const network = options.network || globalConfig.network;
    const wallet = options.wallet || globalConfig.wallet;
    const loglevel = options.loglevel || globalConfig.loglevel;
    const backendServiceUrl = options.backendServiceUrl || globalConfig.backendServiceUrl;

    setLevel(loglevel as any);

    // Initialize backend service URL and remote signer
    this.backendServiceUrl = backendServiceUrl;
    this.remoteSigner = createRemoteSigner(this.backendServiceUrl);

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
   * Get the fee payer public key from the backend service
   * @returns Promise<PublicKey> The fee payer public key
   */
  protected async getFeePayerPublicKey(): Promise<PublicKey> {
    try {
      const response = await fetch(`${this.backendServiceUrl}/fee-payer-public-key`);
      if (!response.ok) {
        throw new Error(`Failed to fetch fee payer public key: ${response.statusText}`);
      }
      const data = await response.json();
      return new PublicKey(data.publicKey);
    } catch (error) {
      throw new Error(`Failed to get fee payer public key from backend service: ${error}`);
    }
  }
}
