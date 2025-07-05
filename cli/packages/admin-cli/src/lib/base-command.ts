import * as anchor from "@coral-xyz/anchor";
import { Coordinator } from "../../../../../target/types/coordinator";
import { createAnchorProvider } from "./provider";
import { ConfigManager } from "./config";
import log, { setLevel } from "../../../../../lib/utils/logging";

export class BaseCommand {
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