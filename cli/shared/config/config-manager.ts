import os from "os";
import path from "path";
import fs from "fs";
import { CrunchConfig } from "./types";
import { resolveBackendServiceUrl } from "../utils/network-resolver";

export class ConfigManager {
  private configPath = path.join(os.homedir(), ".crunch", "config.json");

  private getDefaultConfig(): CrunchConfig {
    const defaultNetwork = "localnet";
    return {
      network: defaultNetwork,
      wallet: "~/.config/solana/id.json",
      loglevel: "info",
      backendServiceUrl: resolveBackendServiceUrl(defaultNetwork),
      profiles: {},
    };
  }

  load(): CrunchConfig {
    const defaultConfig = this.getDefaultConfig();

    try {
      if (fs.existsSync(this.configPath)) {
        const configData = fs.readFileSync(this.configPath, "utf8");
        const savedConfig = JSON.parse(configData);

        // If network changed, auto-update the backend service URL unless explicitly overridden
        if (savedConfig.network && !this.hasExplicitBackendServiceUrl(savedConfig)) {
          savedConfig.backendServiceUrl = resolveBackendServiceUrl(savedConfig.network);
        }

        return { ...defaultConfig, ...savedConfig };
      }
    } catch (error) {
      console.warn("Failed to load config, using defaults");
    }

    // Auto-create config file on first run (as documented)
    this.initializeIfNeeded();
    return defaultConfig;
  }

  /**
   * Check if the config has an explicitly set backendServiceUrl (not network-derived)
   */
  private hasExplicitBackendServiceUrl(config: any): boolean {
    if (!config.backendServiceUrl || !config.network) return false;

    try {
      const expectedUrl = resolveBackendServiceUrl(config.network);
      return config.backendServiceUrl !== expectedUrl;
    } catch {
      // If network resolution fails, assume it's explicit
      return true;
    }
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

    // Auto-update backend service URL when network is changed (unless explicitly overridden)
    if (key === "network") {
      const oldNetwork = config.network;
      const newNetwork = value;
      const newBackendUrl = resolveBackendServiceUrl(newNetwork);
      const currentBackendUrl = config.backendServiceUrl;

      // Only update if current URL matches the expected URL for the old network
      // This preserves explicit user overrides
      try {
        const oldExpectedUrl = resolveBackendServiceUrl(oldNetwork);
        if (currentBackendUrl === oldExpectedUrl) {
          config.backendServiceUrl = newBackendUrl;
          console.log(`Auto-updated backend service URL to: ${newBackendUrl}`);
        }
      } catch {
        // If old network resolution fails, update anyway
        config.backendServiceUrl = newBackendUrl;
        console.log(`Auto-updated backend service URL to: ${newBackendUrl}`);
      }
    }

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
      this.save(this.getDefaultConfig());
    }
  }
}
