import { Command } from "commander";
import { ConfigManager } from "../config";

export function addConfigCommands(program: Command) {
  const configCmd = program
    .command("config")
    .description("Manage CLI configuration");

  configCmd
    .command("show")
    .description("Show current configuration")
    .action(() => {
      const config = new ConfigManager();
      const currentConfig = config.load();
      console.log(JSON.stringify(currentConfig, null, 2));
    });

  configCmd
    .command("set")
    .description("Set configuration value")
    .argument("<key>", "Configuration key (url, wallet, loglevel)")
    .argument("<value>", "Configuration value")
    .action((key: string, value: string) => {
      const config = new ConfigManager();
      try {
        config.set(key, value);
        console.log(`Set ${key} = ${value}`);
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
      const config = new ConfigManager();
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
      const config = new ConfigManager();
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
      const config = new ConfigManager();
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
      const config = new ConfigManager();
      config.initializeIfNeeded();
      console.log("Configuration initialized at ~/.crunch/config.json");
    });
}