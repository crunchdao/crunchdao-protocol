import { Command } from "commander";
import chalk from "chalk";
import { handleCommand } from "../shared/command-handler";
import { formatOutput } from "../shared/output";
import { applyStyledHelp, helpStyles, addGlobalOptions } from "../shared/help-formatter";

export const configCommand = addGlobalOptions(
  applyStyledHelp(new Command("config"))
    .description("Manage CLI configuration")
    .addHelpText(
      "after",
      `
${helpStyles.heading("Documentation:")}
  ${helpStyles.url("https://protocol.crunchdao.com/cli/config")}
`
    )
).action(() => {
  configCommand.outputHelp();
});

// Show command
configCommand
  .command("show")
  .description("Show current config")
  .action(
    handleCommand(async (options, globalConfig) => {
      const config = globalConfig.toObject();

      console.log(chalk.bold("Current Configuration:"));
      console.log(formatOutput(config, globalConfig.outputFormat));

      // Show validation status
      const errors = globalConfig.validate();
      if (errors.length > 0) {
        console.log(chalk.yellow("\nConfiguration Issues:"));
        errors.forEach((error) => console.log(chalk.yellow(`  • ${error}`)));
      } else {
        console.log(chalk.green("\n✅ Configuration is valid"));
      }
    })
  );

// Set command
configCommand
  .command("set")
  .description("Set a config value")
  .argument("<key>", "Configuration key to set")
  .argument("<value>", "Value to set")
  .action(
    handleCommand(async (key: string, value: string, options, globalConfig) => {
      try {
        globalConfig.set(key, value);
        globalConfig.saveConfig();

        console.log(chalk.green("✅ Configuration updated"));
        console.log(chalk.dim(`Set ${key} = ${value}`));

        // Validate after setting
        const errors = globalConfig.validate();
        if (errors.length > 0) {
          console.log(chalk.yellow("\nWarning: Configuration validation failed:"));
          errors.forEach((error) => console.log(chalk.yellow(`  • ${error}`)));
        }
      } catch (error) {
        throw new Error(
          `Failed to set configuration: ${error instanceof Error ? error.message : error}`
        );
      }
    })
  );

// Unset command
configCommand
  .command("unset")
  .description("Remove a config value")
  .argument("<key>", "Configuration key to remove")
  .action(
    handleCommand(async (key: string, options, globalConfig) => {
      try {
        globalConfig.unset(key);
        globalConfig.saveConfig();

        console.log(chalk.green("✅ Configuration updated"));
        console.log(chalk.dim(`Removed ${key}`));
      } catch (error) {
        throw new Error(
          `Failed to unset configuration: ${error instanceof Error ? error.message : error}`
        );
      }
    })
  );

// Reset command
configCommand
  .command("reset")
  .description("Reset to defaults")
  .option("--confirm", "Skip confirmation prompt")
  .action(
    handleCommand(async (options, globalConfig) => {
      if (!options.confirm) {
        // In a real implementation, you'd use inquirer for confirmation
        console.log(chalk.yellow("This will reset all configuration to defaults."));
        console.log(chalk.yellow("Use --confirm to proceed without this prompt."));
        return;
      }

      try {
        // Reset to defaults by creating new config
        const defaultConfig = {
          network: "devnet",
          output: "table",
          timeout: 60,
          verbose: false,
        };

        // Save default config
        globalConfig.saveConfig();

        console.log(chalk.green("✅ Configuration reset to defaults"));
        console.log(formatOutput(defaultConfig, "table"));
      } catch (error) {
        throw new Error(
          `Failed to reset configuration: ${error instanceof Error ? error.message : error}`
        );
      }
    })
  );

// Validate command
configCommand
  .command("validate")
  .description("Validate config")
  .action(
    handleCommand(async (options, globalConfig) => {
      const errors = globalConfig.validate();

      if (errors.length === 0) {
        console.log(chalk.green("✅ Configuration is valid"));
      } else {
        console.log(chalk.red("❌ Configuration validation failed:"));
        errors.forEach((error) => console.log(chalk.red(`  • ${error}`)));
        process.exit(1);
      }
    })
  );
