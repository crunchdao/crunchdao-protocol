import { Command } from "commander";
import {
  applyStyledHelp,
  helpStyles,
  addGlobalOptions,
  propagateGlobalOptions,
} from "../shared/help-formatter";
import {
  CruncherCreateHandler,
  CruncherRegisterHandler,
  CruncherGetAddressHandler,
  CruncherGetHandler,
  CruncherGetClaimRecordHandler,
  CruncherGetClaimableCheckpointsHandler,
  CruncherClaimHandler,
  ModelAddHandler,
  ModelUpdateHandler,
  ModelGetHandler,
  ModelGetCrunchModelsHandler,
} from "../handlers/cruncher-handlers";

export const cruncherCommand = addGlobalOptions(
  applyStyledHelp(new Command("cruncher"))
    .description("Cruncher operations")
    .addHelpText(
      "after",
      `
${helpStyles.heading("Documentation:")}
  ${helpStyles.url("https://protocol.crunchdao.com/cli/cruncher")}
`
    )
).action(() => {
  cruncherCommand.outputHelp();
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

// Create command
cruncherCommand
  .command("create")
  .description("Create a cruncher")
  .argument("<name>", "Name of the cruncher")
  .action(async function (this: Command, name: string) {
    const cmd = new CruncherCreateHandler(getOpts(this));
    await cmd.execute(name);
  });

// Register command
cruncherCommand
  .command("register")
  .description("Register for a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<cruncherName>", "Name of the cruncher")
  .action(async function (this: Command, crunchName: string, cruncherName: string) {
    const cmd = new CruncherRegisterHandler(getOpts(this));
    await cmd.execute(crunchName, cruncherName);
  });

// Get address command
cruncherCommand
  .command("get-address")
  .description("Get cruncher address from wallet address")
  .argument("<walletAddress>", "Wallet address")
  .action(async function (this: Command, walletAddress: string) {
    const cmd = new CruncherGetAddressHandler(getOpts(this));
    await cmd.execute(walletAddress);
  });

// Get command
cruncherCommand
  .command("get")
  .description("Get cruncher info")
  .argument("[walletAddress]", "Wallet address (defaults to current wallet)")
  .action(async function (this: Command, walletAddress?: string) {
    const cmd = new CruncherGetHandler(getOpts(this));
    await cmd.execute(walletAddress);
  });

// Get claim record command
cruncherCommand
  .command("get-claim-record")
  .description("Get claim record for a cruncher in a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<cruncherWalletAddress>", "Cruncher wallet address")
  .action(async function (this: Command, crunchName: string, cruncherWalletAddress: string) {
    const cmd = new CruncherGetClaimRecordHandler(getOpts(this));
    await cmd.execute(crunchName, cruncherWalletAddress);
  });

// Get claimable checkpoints command
cruncherCommand
  .command("get-claimable-checkpoints")
  .description("Get claimable checkpoints for a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(async function (this: Command, crunchName: string) {
    const cmd = new CruncherGetClaimableCheckpointsHandler(getOpts(this));
    await cmd.execute(crunchName);
  });

// Claim command
cruncherCommand
  .command("claim")
  .description("Claim rewards from a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(async function (this: Command, crunchName: string) {
    const cmd = new CruncherClaimHandler(getOpts(this));
    await cmd.execute(crunchName);
  });

// Model subcommand
const modelCommand = applyStyledHelp(new Command("model"))
  .description("Model operations")
  .action(() => {
    modelCommand.outputHelp();
  });

modelCommand
  .command("add")
  .description("Add a model to a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<modelId>", "Model ID")
  .argument("<submissionId>", "Submission ID")
  .argument("<resourceId>", "Resource ID")
  .argument("<hardwareType>", "Hardware type (cpu, gpu, etc.)")
  .argument("<desiredState>", "Desired state (active, inactive)")
  .option("--skip-signature", "Skip model signing")
  .action(async function (
    this: Command,
    crunchName: string,
    modelId: string,
    submissionId: string,
    resourceId: string,
    hardwareType: string,
    desiredState: string,
    options: { skipSignature?: boolean }
  ) {
    const cmd = new ModelAddHandler(getOpts(this));
    await cmd.execute(
      crunchName,
      modelId,
      submissionId,
      resourceId,
      hardwareType,
      desiredState,
      options.skipSignature
    );
  });

modelCommand
  .command("update")
  .description("Update model results")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<modelId>", "Model ID")
  .argument("<updateData>", "Update data as JSON string")
  .option("--skip-signature", "Skip model signing")
  .action(async function (
    this: Command,
    crunchName: string,
    modelId: string,
    updateData: string,
    options: { skipSignature?: boolean }
  ) {
    const cmd = new ModelUpdateHandler(getOpts(this));
    await cmd.execute(crunchName, modelId, updateData, options.skipSignature);
  });

modelCommand
  .command("get")
  .description("Get model info")
  .argument("<modelId>", "Model ID")
  .action(async function (this: Command, modelId: string) {
    const cmd = new ModelGetHandler(getOpts(this));
    await cmd.execute(modelId);
  });

modelCommand
  .command("get-crunch-models")
  .description("Get all models for a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(async function (this: Command, crunchName: string) {
    const cmd = new ModelGetCrunchModelsHandler(getOpts(this));
    await cmd.execute(crunchName);
  });

cruncherCommand.addCommand(modelCommand);

propagateGlobalOptions(cruncherCommand);
