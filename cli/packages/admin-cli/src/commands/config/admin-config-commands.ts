import { Command } from "commander";
import { AdminConfigManager } from "../../config/admin-config-manager";
import { CrunchConfig } from "../../../../../shared/config/types";
import { getNetworkFromUrl } from "../../../../../shared/utils/rpc-resolver";
import { createTable } from "../../../../../shared/utils/table-utils";
import chalk from "chalk";

export function addAdminConfigCommands(program: Command) {
  const configCmd = program
    .command("config")
    .description("Manage admin-cli configuration");

  configCmd
    .command("show")
    .description("Show current configuration file (with masked API key)")
    .action(() => {
      const config = new AdminConfigManager();
      const currentConfig = config.showConfig(); // This will mask the API key
      const { profiles, ...configWithoutProfiles } = currentConfig;

      console.log(chalk.cyan.bold(`\nAdmin CLI Configuration`));
      console.log(chalk.gray('═'.repeat(90)));

      const settingTable = createTable({colWidths: [25, 65]});
      Object.entries(configWithoutProfiles).forEach(([key, value]) => {
        // Show API key with special formatting if it exists
        let displayValue = value;
        if (key === 'apiKey' && value) {
          displayValue = chalk.yellow(value) + chalk.gray(' (masked)');
        } else {
          displayValue = chalk.grey(value);
        }

        settingTable.push([
          chalk.yellow(key),
          displayValue,
        ]);
      });
      console.log(settingTable.toString());

      console.log(chalk.cyan.bold(`\n\nProfiles`));
      console.log(chalk.gray('═'.repeat(90)));

      const profileTable = createTable({colWidths: [20, 70]});
      Object.entries(profiles).forEach(([key, value]) => {
        // Clone the profile and mask API key for display
        const displayProfile = { ...value };
        if (displayProfile.apiKey) {
          displayProfile.apiKey = displayProfile.apiKey + ' (masked)';
        }

        profileTable.push([
          chalk.yellow(key),
          chalk.grey(JSON.stringify(displayProfile, null, 2)),
        ]);
      });
      console.log(profileTable.toString());

      // Show security note if API key is configured
      if (currentConfig.apiKey || Object.values(profiles).some(p => p.apiKey)) {
        console.log(chalk.cyan.bold(`\n\nSecurity Note`));
        console.log(chalk.gray('═'.repeat(90)));
        console.log(chalk.yellow('⚠️  API keys are masked in display for security.'));
        console.log(chalk.gray('   The actual values are used by tournament commands.'));
      }
    });

  configCmd
    .command("active")
    .description("Show resolved/active configuration values")
    .action(() => {
      const config = new AdminConfigManager();
      const globalConfig = config.load(); // Get actual config, not masked version

      // Show config file values with source indication
      const defaults = {
        url: 'mainnet-beta',
        wallet: '~/.config/solana/id.json',
        loglevel: 'info',
        output: null,
        multisigAddress: null,
        apiKey: null
      };

      console.log("Admin CLI Configuration Resolution:");
      console.log("═".repeat(60));

      // Helper function to show source
      const showValue = (key: string, displayName: string) => {
        const configValue = globalConfig[key as keyof CrunchConfig];
        const defaultValue = defaults[key as keyof typeof defaults];

        if (configValue !== undefined && configValue !== defaultValue) {
          // Mask API key in active display too
          let displayValue = configValue;
          if (key === 'apiKey' && configValue) {
            displayValue = typeof configValue === 'string' && configValue.length > 8
              ? `${configValue.substring(0, 4)}${'*'.repeat(configValue.length - 8)}${configValue.substring(configValue.length - 4)}`
              : '*'.repeat(configValue.toString().length);
            displayValue += ' (masked)';
          }
          console.log(`${displayName.padEnd(15)} ${displayValue} (from config)`);
        } else {
          console.log(`${displayName.padEnd(15)} ${defaultValue || 'none'} (default)`);
        }
      };

      showValue('url', 'URL:');

      // Special handling for network
      const url = globalConfig.url || defaults.url;
      const network = getNetworkFromUrl(url);
      console.log(`${'Network:'.padEnd(15)} ${network} (derived from URL)`);

      showValue('wallet', 'Wallet:');
      showValue('loglevel', 'Log Level:');
      showValue('output', 'Output Format:');
      showValue('multisigAddress', 'Multisig:');
      showValue('apiKey', 'API Key:');

      console.log("\nNote: CLI options (--url, --wallet, etc.) override these values");
      console.log("Priority: CLI options > config file > defaults");

      // Show active profile hint if any profiles exist
      if (globalConfig.profiles && Object.keys(globalConfig.profiles).length > 0) {
        console.log(`\nAvailable profiles: ${Object.keys(globalConfig.profiles).join(', ')}`);
        console.log("Use 'config use-profile <name>' to apply profile settings");
      }
    });

  configCmd
    .command("set")
    .description("Set configuration value")
    .argument("<key>", "Configuration key (url, wallet, loglevel, apiKey)")
    .argument("<value>", "Configuration value")
    .action((key: string, value: string) => {
      const config = new AdminConfigManager();
      try {
        config.set(key, value);

        // Special message for API key
        if (key === 'apiKey') {
          if (value === '') {
            console.log(`Removed API key from configuration`);
          } else {
            console.log(`Set API key (masked for security)`);
            console.log(`Use 'config show' to see masked value`);
          }
        } else {
          console.log(`Set ${key} = ${value}`);
        }
      } catch (error) {
        console.error(error instanceof Error ? error.message : 'Unknown error');
        process.exit(1);
      }
    });

  configCmd
    .command("use-profile")
    .description("Switch to a configuration profile")
    .argument("<profile>", "Profile name")
    .action((profile: string) => {
      const config = new AdminConfigManager();
      try {
        config.useProfile(profile);
        console.log(`Switched to profile: ${profile}`);
      } catch (error) {
        console.error(error instanceof Error ? error.message : 'Unknown error');
        process.exit(1);
      }
    });

  configCmd
    .command("list-profiles")
    .description("List available configuration profiles")
    .action(() => {
      const config = new AdminConfigManager();
      const profiles = config.listProfiles();
      if (profiles.length === 0) {
        console.log("No profiles configured");
      } else {
        console.log("Available profiles:");
        profiles.forEach(profile => console.log(`  - ${profile}`));
      }
    });

  configCmd
    .command("save-profile")
    .description("Save current configuration as a profile")
    .argument("<profile>", "Profile name to save")
    .action((profile: string) => {
      const config = new AdminConfigManager();
      try {
        config.saveCurrentAsProfile(profile);
        console.log(`Current configuration saved as profile: ${profile}`);
      } catch (error) {
        console.error(error instanceof Error ? error.message : 'Unknown error');
        process.exit(1);
      }
    });

  configCmd
    .command("init")
    .description("Initialize configuration file with defaults")
    .action(() => {
      const config = new AdminConfigManager();
      config.initializeIfNeeded();
      console.log("Configuration initialized at ~/.crunch/config.json");
    });
}