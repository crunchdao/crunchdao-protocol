import { Command } from "commander";
import {
  applyStyledHelp,
  helpStyles,
  addGlobalOptions,
  propagateGlobalOptions,
} from "../shared/help-formatter";
import {
  CoordinatorListHandler,
  CoordinatorRegisterHandler,
  CoordinatorGetHandler,
  CoordinatorGetConfigHandler,
  CoordinatorResetHotkeyHandler,
  CoordinatorSetEmissionConfigHandler,
  CoordinatorSetCertificateHandler,
  CoordinatorGetCertificateHandler,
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

// Helper function to get options from command context
function getOpts(cmd: Command) {
  const opts = cmd.optsWithGlobals();
  return {
    url: opts.url || opts.network,
    wallet: opts.wallet,
    multisig: opts.multisig,
    output: opts.output,
    quiet: opts.quiet,
  };
}

// List command
coordinatorCommand
  .command("list")
  .description("List all coordinators")
  .action(async function (this: Command) {
    const cmd = new CoordinatorListHandler(getOpts(this));
    await cmd.execute();
  });

// Register command
coordinatorCommand
  .command("register")
  .description("Register as a coordinator")
  .argument("<name>", "Coordinator name")
  .action(async function (this: Command, name: string) {
    const cmd = new CoordinatorRegisterHandler(getOpts(this));
    await cmd.execute(name);
  });

// Get command
coordinatorCommand
  .command("get")
  .description("Get coordinator details")
  .argument("[owner]", "Owner address (defaults to current wallet)")
  .action(async function (this: Command, owner?: string) {
    const cmd = new CoordinatorGetHandler(getOpts(this));
    await cmd.execute(owner);
  });

// Get config command
coordinatorCommand
  .command("get-config")
  .description("Get coordinator config")
  .action(async function (this: Command) {
    const cmd = new CoordinatorGetConfigHandler(getOpts(this));
    await cmd.execute();
  });

// Reset hotkey command
coordinatorCommand
  .command("reset-hotkey")
  .description("Reset/regenerate the SMP hotkey")
  .action(async function (this: Command) {
    const cmd = new CoordinatorResetHotkeyHandler(getOpts(this));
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
    const cmd = new CoordinatorSetEmissionConfigHandler(getOpts(this));
    await cmd.execute(coordinatorPct, stakerPct, crunchFundPct);
  });

// Certificate subcommand group: crunch coordinator cert get|set
const certCommand = coordinatorCommand
  .command("cert")
  .description("Manage coordinator certificate");

certCommand
  .command("set")
  .description("Set coordinator certificate public key hash")
  .argument("<certPubkeyDer>", "Base64-encoded DER public key of the certificate")
  .option("-s, --slot <slot>", "Certificate slot: 0 (primary) or 1 (secondary)", "0")
  .action(async function (this: Command, certPubkeyDer: string, options: { slot: string }) {
    const cmd = new CoordinatorSetCertificateHandler(getOpts(this));
    await cmd.execute(certPubkeyDer, options.slot);
  });

certCommand
  .command("get")
  .description("Get coordinator certificate details")
  .argument("[owner]", "Owner address (defaults to current wallet)")
  .action(async function (this: Command, owner?: string) {
    const cmd = new CoordinatorGetCertificateHandler(getOpts(this));
    await cmd.execute(owner);
  });

propagateGlobalOptions(coordinatorCommand);
