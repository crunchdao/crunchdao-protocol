import os from "os";
import path from "path";
import fs from "fs";
import { CrunchConfig } from "./types";

export class ConfigManager {
  private configPath = path.join(os.homedir(), ".crunch", "config.json");

  private defaultConfig: CrunchConfig = {
    network: "localnet",
    wallet: "~/.config/solana/id.json",
    loglevel: "info",
    backendServiceUrl: "http://localhost:3001",
    profiles: {},
  };

  load(): CrunchConfig {
    try {
      if (fs.existsSync(this.configPath)) {
        const configData = fs.readFileSync(this.configPath, "utf8");
        const config = JSON.parse(configData);
        return { ...this.defaultConfig, ...config };
      }
    } catch (error) {
      console.warn("Failed to load config, using defaults");
    }

    // Auto-create config file on first run (as documented)
    this.initializeIfNeeded();
    return this.defaultConfig;
  }

  save(config: CrunchConfig): void {
    try {
      const configDir = path.dirname(this.configPath);
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
      }
      fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2));
    } catch (error) {
      console.error("Failed to save config:", error);
    }
  }

  set(key: string, value: string): void {
    const validKeys = ["network", "wallet", "loglevel", "backendServiceUrl"];
    if (!validKeys.includes(key)) {
      throw new Error(`Invalid configuration key: ${key}. Valid keys: ${validKeys.join(", ")}`);
    }

    // Validate network values
    if (key === "network" && !["localnet", "devnet", "mainnet"].includes(value)) {
      throw new Error(`Invalid network: ${value}. Valid networks: localnet, devnet, mainnet`);
    }

    // Validate loglevel values
    if (key === "loglevel" && !["debug", "info", "warn", "error"].includes(value)) {
      throw new Error(`Invalid loglevel: ${value}. Valid levels: debug, info, warn, error`);
    }

    // Validate backendServiceUrl values
    if (key === "backendServiceUrl") {
      try {
        new URL(value);
      } catch (error) {
        throw new Error(
          `Invalid backendServiceUrl: ${value}. Must be a valid URL (e.g., http://localhost:3001)`
        );
      }
    }

    const config = this.load();
    (config as any)[key] = value;
    this.save(config);
  }

  useProfile(profileName: string): void {
    const config = this.load();
    const profile = config.profiles[profileName];
    if (profile) {
      // Apply profile settings to active config, preserving profiles
      const updatedConfig = { ...config };
      Object.assign(updatedConfig, profile);
      // Preserve the original profiles object
      updatedConfig.profiles = config.profiles;
      this.save(updatedConfig);
    } else {
      throw new Error(`Profile '${profileName}' not found`);
    }
  }

  // List available profiles
  listProfiles(): string[] {
    const config = this.load();
    return Object.keys(config.profiles);
  }

  // Initialize config file with defaults if it doesn't exist
  initializeIfNeeded(): void {
    if (!fs.existsSync(this.configPath)) {
      this.save(this.defaultConfig);
    }
  }
}
