import { Command } from "commander";
import { applyStyledHelp, helpStyles, addGlobalOptions } from "../shared/help-formatter";
import {
  CoordinatorListHandler,
  CoordinatorRegisterHandler,
  CoordinatorGetHandler,
  CoordinatorGetConfigHandler,
  CoordinatorResetHotkeyHandler,
  CoordinatorSetEmissionConfigHandler,
} from "../handlers/coordinator-handlers";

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
  .action(async function (this: Command) {
    const opts = this.optsWithGlobals();
    const cmd = new CoordinatorListHandler({
      url: opts.url || opts.network,
      wallet: opts.wallet,
      output: opts.output,
      quiet: opts.quiet,
    });
    await cmd.execute();
  });

// Register command
coordinatorCommand
  .command("register")
  .description("Register as a coordinator")
  .argument("<name>", "Coordinator name")
  .action(async function (this: Command, name: string) {
    const opts = this.optsWithGlobals();
    const cmd = new CoordinatorRegisterHandler({
      url: opts.url || opts.network,
      wallet: opts.wallet,
      output: opts.output,
      quiet: opts.quiet,
    });
    await cmd.execute(name);
  });

// Get command
coordinatorCommand
  .command("get")
  .description("Get coordinator details")
  .argument("[owner]", "Owner address (defaults to current wallet)")
  .action(async function (this: Command, owner?: string) {
    const opts = this.optsWithGlobals();
    const cmd = new CoordinatorGetHandler({
      url: opts.url || opts.network,
      wallet: opts.wallet,
      output: opts.output,
      quiet: opts.quiet,
    });
    await cmd.execute(owner);
  });

// Get config command
coordinatorCommand
  .command("get-config")
  .description("Get coordinator config")
  .action(async function (this: Command) {
    const opts = this.optsWithGlobals();
    const cmd = new CoordinatorGetConfigHandler({
      url: opts.url || opts.network,
      wallet: opts.wallet,
      output: opts.output,
      quiet: opts.quiet,
    });
    await cmd.execute();
  });

// Reset hotkey command
coordinatorCommand
  .command("reset-hotkey")
  .description("Reset/regenerate the SMP hotkey")
  .action(async function (this: Command) {
    const opts = this.optsWithGlobals();
    const cmd = new CoordinatorResetHotkeyHandler({
      url: opts.url || opts.network,
      wallet: opts.wallet,
      output: opts.output,
      quiet: opts.quiet,
    });
    await cmd.execute();
  });

// Set emission config command
coordinatorCommand
  .command("set-emission-config")
  .description("Set emission config percentages (must sum to 100)")
  .argument("<coordinatorPct>", "Coordinator percentage")
  .argument("<stakerPct>", "Staker percentage")
  .argument("<crunchFundPct>", "Crunch Fund percentage")
  .action(async function (
    this: Command,
    coordinatorPct: string,
    stakerPct: string,
    crunchFundPct: string
  ) {
    const opts = this.optsWithGlobals();
    const cmd = new CoordinatorSetEmissionConfigHandler({
      url: opts.url || opts.network,
      wallet: opts.wallet,
      output: opts.output,
      quiet: opts.quiet,
    });
    await cmd.execute(coordinatorPct, stakerPct, crunchFundPct);
  });
