import fs from "fs";
import path from "path";
import os from "os";
import chalk from "chalk";

export interface GlobalOptions {
  network?: string;
  wallet?: string;
  url?: string;
  output?: "json" | "table" | "yaml";
  verbose?: boolean;
  quiet?: boolean;
  config?: string;
  dryRun?: boolean;
  timeout?: string;
}

export interface CliConfig {
  network: string;
  wallet?: string;
  rpcUrl?: string;
  output: "json" | "table" | "yaml";
  timeout: number;
  verbose: boolean;
}

export class GlobalConfig {
  private config: CliConfig;
  private configPath: string;

  constructor() {
    this.configPath = path.join(os.homedir(), ".crunch", "config.json");
    this.config = this.loadConfig();
  }

  get network(): string {
    return this.config.network;
  }

  get wallet(): string | undefined {
    return this.config.wallet;
  }

  get rpcUrl(): string | undefined {
    return this.config.rpcUrl;
  }

  get outputFormat(): "json" | "table" | "yaml" {
    return this.config.output;
  }

  get timeout(): number {
    return this.config.timeout;
  }

  get verbose(): boolean {
    return this.config.verbose;
  }

  private loadConfig(): CliConfig {
    const defaultConfig: CliConfig = {
      network: "devnet",
      output: "table",
      timeout: 60,
      verbose: false,
    };

    try {
      if (fs.existsSync(this.configPath)) {
        const fileConfig = JSON.parse(fs.readFileSync(this.configPath, "utf8"));
        return { ...defaultConfig, ...fileConfig };
      }
    } catch {
      console.warn(chalk.yellow(`Warning: Could not load config from ${this.configPath}`));
    }

    return defaultConfig;
  }

  public saveConfig(): void {
    try {
      const configDir = path.dirname(this.configPath);
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
      }
      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2));
    } catch (error) {
      throw new Error(`Could not save config to ${this.configPath}: ${error}`);
    }
  }

  public applyOptions(options: GlobalOptions): void {
    if (options.network) this.config.network = options.network;
    if (options.wallet) this.config.wallet = options.wallet;
    if (options.url) this.config.rpcUrl = options.url;
    if (options.output) this.config.output = options.output;
    if (options.verbose) this.config.verbose = options.verbose;
    if (options.timeout) this.config.timeout = parseInt(options.timeout);
  }

  public set(key: string, value: string): void {
    switch (key) {
      case "network":
        if (!["mainnet-beta", "testnet", "devnet", "localhost"].includes(value)) {
          throw new Error(`Invalid network: ${value}`);
        }
        this.config.network = value;
        break;
      case "wallet":
        this.config.wallet = value;
        break;
      case "rpc-url":
        this.config.rpcUrl = value;
        break;
      case "output":
        if (!["json", "table", "yaml"].includes(value)) {
          throw new Error(`Invalid output format: ${value}`);
        }
        this.config.output = value as "json" | "table" | "yaml";
        break;
      case "timeout":
        this.config.timeout = parseInt(value);
        break;
      default:
        throw new Error(`Unknown config key: ${key}`);
    }
  }

  public unset(key: string): void {
    switch (key) {
      case "wallet":
        delete this.config.wallet;
        break;
      case "rpc-url":
        delete this.config.rpcUrl;
        break;
      default:
        throw new Error(`Cannot unset required config key: ${key}`);
    }
  }

  public validate(): string[] {
    const errors: string[] = [];

    if (this.config.wallet && !fs.existsSync(this.config.wallet)) {
      errors.push(`Wallet file not found: ${this.config.wallet}`);
    }

    if (this.config.timeout <= 0) {
      errors.push("Timeout must be a positive number");
    }

    return errors;
  }

  public toObject(): CliConfig {
    return { ...this.config };
  }
}
