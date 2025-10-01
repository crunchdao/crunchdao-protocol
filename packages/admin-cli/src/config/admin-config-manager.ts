import { ConfigManager } from "@crunchdao/shared-cli/config/config-manager";
import { CrunchConfig } from "@crunchdao/shared-cli/config/types";

export class AdminConfigManager extends ConfigManager {
  /**
   * Show config with masked API key for security
   */
  showConfig(): CrunchConfig {
    const config = this.load();

    // Create a copy for display with masked API key
    const displayConfig = { ...config };

    if (displayConfig.apiKey) {
      // Show first 4 characters and mask the rest
      const apiKey = displayConfig.apiKey;
      displayConfig.apiKey =
        apiKey.length > 8
          ? `${apiKey.substring(0, 4)}${"*".repeat(apiKey.length - 8)}${apiKey.substring(
              apiKey.length - 4
            )}`
          : `${"*".repeat(apiKey.length)}`;
    }

    // Also mask API keys in profiles
    if (displayConfig.profiles) {
      displayConfig.profiles = { ...displayConfig.profiles };
      for (const profileName in displayConfig.profiles) {
        const profile = { ...displayConfig.profiles[profileName] };
        if (profile.apiKey) {
          const apiKey = profile.apiKey;
          profile.apiKey =
            apiKey.length > 8
              ? `${apiKey.substring(0, 4)}${"*".repeat(apiKey.length - 8)}${apiKey.substring(
                  apiKey.length - 4
                )}`
              : `${"*".repeat(apiKey.length)}`;
        }
        displayConfig.profiles[profileName] = profile;
      }
    }

    return displayConfig;
  }

  /**
   * Get the actual API key value (unmasked) for use in commands
   */
  getApiKey(): string | undefined {
    const config = this.load();
    return config.apiKey;
  }
}
