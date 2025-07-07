import * as anchor from "@coral-xyz/anchor";
import { ConfigManager } from "../config";
import { createAnchorProvider } from "../providers";
import { setLevel } from "../../../lib/utils/logging";
import { Coordinator } from "../../../target/types/coordinator";

export abstract class BaseCommand {
  protected config: ConfigManager;
  protected provider: anchor.AnchorProvider;
  protected program: anchor.Program<Coordinator>;

  constructor(options: { network?: string; wallet?: string; loglevel?: string }) {
    this.config = new ConfigManager();
    const globalConfig = this.config.load();
    
    const network = options.network || globalConfig.network;
    const wallet = options.wallet || globalConfig.wallet;
    const loglevel = options.loglevel || globalConfig.loglevel;
    
    setLevel(loglevel as any);
    
    this.provider = createAnchorProvider(network, wallet);
    anchor.setProvider(this.provider);
    
    this.program = anchor.workspace.Coordinator as anchor.Program<Coordinator>;
  }
}