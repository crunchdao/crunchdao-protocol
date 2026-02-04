import { Command } from "commander";
import chalk from "chalk";
import { applyStyledHelp, colors, helpStyles, addGlobalOptions } from "../shared/help-formatter";

export const coordinatorCommand = addGlobalOptions(
  applyStyledHelp(new Command("coordinator"))
    .description("Coordinator operations")
    .addHelpText(
      "after",
      `
${helpStyles.heading("Documentation:")}
  ${helpStyles.url("https://protocol.crunchdao.com/cli/coordinator")}
`
    )
).action(() => {
  coordinatorCommand.outputHelp();
});

// List command
coordinatorCommand
  .command("list")
  .description("List all coordinators")
  .action(async () => {
    console.log(chalk.bold("Coordinators:"));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Register command
coordinatorCommand
  .command("register")
  .description("Register as a coordinator")
  .argument("<name>", "Coordinator name")
  .action(async (name: string) => {
    console.log(colors.success(`✅ Registered coordinator: ${name}`));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Get command
coordinatorCommand
  .command("get")
  .description("Get coordinator details")
  .argument("[owner]", "Owner address (defaults to current wallet)")
  .action(async (owner?: string) => {
    console.log(chalk.bold("Coordinator Details:"));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Get config command
coordinatorCommand
  .command("get-config")
  .description("Get coordinator config")
  .action(async () => {
    console.log(chalk.bold("Coordinator Config:"));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Reset hotkey command
coordinatorCommand
  .command("reset-hotkey")
  .description("Reset/regenerate the SMP hotkey")
  .action(async () => {
    console.log(colors.success("✅ Hotkey reset"));
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });

// Set emission config command
coordinatorCommand
  .command("set-emission-config")
  .description("Set emission config percentages")
  .argument("<coordinatorPct>", "Coordinator percentage")
  .argument("<stakerPct>", "Staker percentage")
  .argument("<crunchFundPct>", "Crunch Fund percentage")
  .action(async (coordinatorPct: string, stakerPct: string, crunchFundPct: string) => {
    console.log(
      colors.success(
        `✅ Emission config set: ${coordinatorPct}% / ${stakerPct}% / ${crunchFundPct}%`
      )
    );
    console.log(chalk.dim("(Full implementation requires SDK integration)"));
  });
