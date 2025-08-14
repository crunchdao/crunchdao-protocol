import * as anchor from "@coral-xyz/anchor";
import { ConfigManager } from "../config";
import { createAnchorProvider } from "../providers";
import { setLevel } from "../../../lib/utils/logging";
import log from "../../../lib/utils/logging";
import { Coordinator } from "../../../target/types/coordinator";
import CoordinatorIDL from "../../../target/idl/coordinator.json";

export abstract class BaseCommand {
  protected config: ConfigManager;
  protected provider: anchor.AnchorProvider;
  protected program: anchor.Program<Coordinator>;
  protected resolvedOptions: { network: string; wallet: string; loglevel: string };

  constructor(options: { network?: string; wallet?: string; loglevel?: string }) {
    this.config = new ConfigManager();
    const globalConfig = this.config.load();
    
    const network = options.network || globalConfig.network;
    const wallet = options.wallet || globalConfig.wallet;
    const loglevel = options.loglevel || globalConfig.loglevel;
    setLevel(loglevel as any);
    
    // Store resolved options for use in error handlers
    this.resolvedOptions = { network, wallet, loglevel };
    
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


}